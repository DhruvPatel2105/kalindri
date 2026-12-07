/**
 * Reader for the Write Email question file (write-email-banks.json):
 *
 *   { primaryBank: [...], secondaryBank: [...] }
 *
 * each question { number, scenario, bullet_points (exactly 3), recipient,
 * register, inferred? }. Pure — no database or file access — so the rules are
 * unit-tested. Everything is checked before anything is written: exactly three
 * non-empty bullet points, a non-empty scenario and recipient, a valid
 * register, unique numbers. Wording is kept as supplied (only surrounding
 * spaces are trimmed). `model_answer` is not required: none was supplied.
 */

import { z } from "zod";

import { writeEmailSchema, type WriteEmailPayload } from "@/lib/questions/schemas/write-email";

const fileQuestionSchema = z
  .object({
    number: z.number().int().positive(),
    scenario: z.string().min(1),
    bullet_points: z.array(z.string().min(1)).length(3),
    recipient: z.string().min(1),
    register: z.enum(["formal", "informal"]),
    inferred: z.array(z.string()).optional(),
  })
  .passthrough();

export const writeEmailFileSchema = z
  .object({
    primaryBank: z.array(fileQuestionSchema),
    secondaryBank: z.array(fileQuestionSchema),
  })
  .passthrough();

export type WriteEmailFile = z.infer<typeof writeEmailFileSchema>;
export type WriteEmailFileQuestion = z.infer<typeof fileQuestionSchema>;

export interface MappedEmailQuestion {
  number: number;
  payload: WriteEmailPayload;
  /** Fields the file says were guessed rather than supplied, for the owner to confirm. */
  inferred: string[];
}

export interface EmailBankProblem {
  bank: "primaryBank" | "secondaryBank";
  number: number;
  errors: string[];
}

export function mapEmailQuestion(
  question: WriteEmailFileQuestion,
): { ok: true; value: MappedEmailQuestion } | { ok: false; errors: string[] } {
  const bullets = question.bullet_points.map((point) => point.trim());
  const errors: string[] = [];
  if (bullets.some((point) => point === "")) errors.push("A bullet point is blank.");
  if (new Set(bullets.map((point) => point.toLowerCase())).size !== bullets.length) errors.push("Two bullet points are the same.");
  if (question.scenario.trim() === "") errors.push("The scenario is blank.");
  if (question.recipient.trim() === "") errors.push("The recipient is blank.");
  if (errors.length > 0) return { ok: false, errors };

  const parsed = writeEmailSchema.safeParse({
    scenario: question.scenario.trim(),
    bullet_points: bullets,
    recipient: question.recipient.trim(),
    register: question.register,
  });
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((issue) => issue.message) };
  return { ok: true, value: { number: question.number, payload: parsed.data, inferred: question.inferred ?? [] } };
}

export function mapEmailBank(
  bank: "primaryBank" | "secondaryBank",
  questions: readonly WriteEmailFileQuestion[],
): { questions: MappedEmailQuestion[]; problems: EmailBankProblem[] } {
  const mapped: MappedEmailQuestion[] = [];
  const problems: EmailBankProblem[] = [];
  const seen = new Set<number>();
  for (const question of [...questions].sort((a, b) => a.number - b.number)) {
    const extra: string[] = [];
    if (seen.has(question.number)) extra.push(`Number ${question.number} is used twice.`);
    seen.add(question.number);
    const result = mapEmailQuestion(question);
    if (!result.ok || extra.length > 0) problems.push({ bank, number: question.number, errors: [...extra, ...(result.ok ? [] : result.errors)] });
    else mapped.push(result.value);
  }
  return { questions: mapped, problems };
}
