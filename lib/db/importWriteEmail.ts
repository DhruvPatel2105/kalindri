/**
 * Loads the Write Email question file into the database.
 *
 * Run with:
 *   npm run import-write-email -- [file] [--dry-run] [--update]
 *
 * file defaults to import-data/write-email-banks.json (git-ignored — the question
 * bank must not end up in the repository).
 *
 *   - primaryBank → WRITE-EMAIL-PRI-001…, tagged bank:primary
 *   - secondaryBank → WRITE-EMAIL-SEC-001…, tagged bank:secondary
 *   - all are published WRITE_EMAIL questions marked is_seed_data = true
 *     (sample content, deletable in one step) until the real bank replaces them
 *   - two published question sets, "Primary Question Bank" and "Secondary Question
 *     Bank", list each bank in numbered order; the Practice page and the three
 *     tests (Primary, Secondary, All Questions) are built from them.
 *
 * Safe by design: everything is validated first (nothing is written if anything is
 * wrong); --dry-run touches no database; the write is one transaction; re-running is
 * idempotent. An existing question whose stored text differs from the file is NEVER
 * overwritten silently: it is reported and left alone unless --update is given, and
 * then its previous contents are saved next to the file first.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { mapEmailBank, writeEmailFileSchema, type MappedEmailQuestion } from "@/lib/import/parseWriteEmailBanks";
import { PRACTICE_BANKS } from "@/lib/practice/practiceBanks";
import { BANK_PRIMARY_TAG, BANK_SECONDARY_TAG } from "@/lib/questions/banks";

import { organizations, questions, questionSets } from "./schema";
import { sslFor } from "./ssl";

const ORG_SLUG = "kalindri";
const WRITING_PART = 1; // lib/questions/types.ts PART_BY_TYPE: WRITE_EMAIL
const pad = (n: number) => String(n).padStart(3, "0");

const BANKS = [
  { key: "primaryBank", prefix: "WRITE-EMAIL-PRI-", tag: BANK_PRIMARY_TAG, setTitle: PRACTICE_BANKS.WRITE_EMAIL?.[0]?.setTitle ?? "Primary Question Bank", label: "primary" },
  { key: "secondaryBank", prefix: "WRITE-EMAIL-SEC-", tag: BANK_SECONDARY_TAG, setTitle: PRACTICE_BANKS.WRITE_EMAIL?.[1]?.setTitle ?? "Secondary Question Bank", label: "secondary" },
] as const;

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "dry-run": { type: "boolean", default: false }, update: { type: "boolean", default: false } },
  });
  const filePath = positionals[0] ?? "import-data/write-email-banks.json";

  const parsedFile = writeEmailFileSchema.safeParse(JSON.parse(readFileSync(filePath, "utf8")));
  if (!parsedFile.success) {
    throw new Error(`The file isn't in the expected shape:\n${parsedFile.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  const mapped = BANKS.map((bank) => ({ bank, ...mapEmailBank(bank.key, parsedFile.data[bank.key]) }));
  const problems = mapped.flatMap((m) => m.problems);
  if (problems.length > 0) {
    for (const p of problems) console.error(`  - ${p.bank} #${p.number}: ${p.errors.join(" ")}`);
    throw new Error(`${problems.length} question(s) have problems. Fix the file and re-run — nothing was imported.`);
  }
  for (const m of mapped) console.log(`${m.bank.label}: ${m.questions.length} valid questions.`);
  const inferred = mapped.flatMap((m) => m.questions.filter((q) => q.inferred.length > 0).map((q) => `${m.bank.label} #${q.number}: ${q.inferred.join(", ")}`));
  console.log(`\nInferred (not in the supplied text — please confirm): ${inferred.length} question(s)\n  ${inferred.join("\n  ")}`);

  if (values["dry-run"]) {
    console.log("\nDry run: nothing written.");
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set (see .env.local).");
  const client = postgres(databaseUrl, { prepare: false, max: 1, ssl: sslFor(databaseUrl) });
  const db = drizzle(client);

  try {
    const [org] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, ORG_SLUG)).limit(1);
    if (!org) throw new Error(`No organization "${ORG_SLUG}".`);

    const stored = await db
      .select({ id: questions.id, externalId: questions.externalId, payload: questions.payload })
      .from(questions)
      .where(and(eq(questions.orgId, org.id), eq(questions.type, "WRITE_EMAIL")));
    const byExternal = new Map(stored.map((row) => [row.externalId, row]));

    const inserts: { externalId: string; bankIndex: number; question: MappedEmailQuestion }[] = [];
    const updates: { id: string; externalId: string; before: unknown; question: MappedEmailQuestion }[] = [];
    const differing: string[] = [];
    let identical = 0;
    const idsByBank: string[][] = [[], []];
    const pendingByBank: { externalId: string }[][] = [[], []];

    mapped.forEach((m, bankIndex) => {
      for (const question of m.questions) {
        const externalId = `${m.bank.prefix}${pad(question.number)}`;
        const existing = byExternal.get(externalId);
        if (!existing) {
          inserts.push({ externalId, bankIndex, question });
          pendingByBank[bankIndex]?.push({ externalId });
        } else {
          idsByBank[bankIndex]?.push(existing.id);
          if (sameJson(existing.payload, question.payload)) identical += 1;
          else if (values.update) updates.push({ id: existing.id, externalId, before: existing.payload, question });
          else differing.push(externalId);
        }
      }
    });

    console.log(`\nTo add (${inserts.length}): ${inserts.map((i) => i.externalId).join(", ") || "—"}`);
    console.log(`Already stored and identical to the file: ${identical}`);
    if (differing.length > 0) console.log(`Stored but DIFFERENT from the file (left unchanged; use --update to apply): ${differing.join(", ")}`);
    if (updates.length > 0) console.log(`To update (--update): ${updates.map((u) => u.externalId).join(", ")}`);

    if (inserts.length === 0 && updates.length === 0) {
      console.log("\nNothing to write for questions; refreshing the two question sets only.");
    }

    if (updates.length > 0) {
      const backupPath = `import-data/write-email-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      writeFileSync(backupPath, JSON.stringify(updates.map((u) => ({ id: u.id, externalId: u.externalId, payload: u.before })), null, 2));
      console.log(`Backup of the ${updates.length} questions about to change: ${backupPath}`);
    }

    await db.transaction(async (tx) => {
      for (const u of updates) await tx.update(questions).set({ payload: u.question.payload }).where(eq(questions.id, u.id));
      for (const item of inserts) {
        const bank = BANKS[item.bankIndex];
        if (!bank) continue;
        const [row] = await tx
          .insert(questions)
          .values({
            orgId: org.id,
            externalId: item.externalId,
            type: "WRITE_EMAIL",
            part: WRITING_PART,
            payload: item.question.payload,
            tags: [bank.tag],
            status: "published",
            isActive: true,
            source: "institute",
            sourceNotes: `Write Email ${bank.label} bank #${item.question.number}; sample content${item.question.inferred.length > 0 ? `; inferred: ${item.question.inferred.join(", ")}` : ""}`,
            isSeedData: true,
          })
          .returning({ id: questions.id });
        if (!row) throw new Error(`Couldn't insert ${item.externalId}.`);
        idsByBank[item.bankIndex]?.push(row.id);
      }

      // the two sets, in numbered order (ids were collected in bank order)
      for (const [bankIndex, bank] of BANKS.entries()) {
        const ids = idsByBank[bankIndex] ?? [];
        const [set] = await tx
          .select({ id: questionSets.id })
          .from(questionSets)
          .where(and(eq(questionSets.orgId, org.id), eq(questionSets.type, "WRITE_EMAIL"), eq(questionSets.title, bank.setTitle), eq(questionSets.isBank, false)))
          .limit(1);
        if (set) {
          await tx.update(questionSets).set({ questionIds: ids, status: "published", isActive: true, updatedAt: new Date() }).where(eq(questionSets.id, set.id));
          console.log(`Set "${bank.setTitle}": updated (${ids.length} questions).`);
        } else {
          await tx.insert(questionSets).values({ orgId: org.id, type: "WRITE_EMAIL", title: bank.setTitle, questionIds: ids, status: "published", isActive: true, isBank: false, isSeedData: true });
          console.log(`Set "${bank.setTitle}": created (${ids.length} questions).`);
        }
      }
    });
    console.log(`\nDone: ${inserts.length} added, ${updates.length} updated.`);
  } finally {
    await client.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
