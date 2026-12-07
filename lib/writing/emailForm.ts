/**
 * Write Email — the Form trait and word count, scored by rule (no model). Lives here, not in lib/scoring/deterministic, because it is not a registry scorer: the full Write Email score needs AI marking.
 * docs/02-scoring-spec.md: Form 2 = 50–120 words · 1 = 30–49 or 121–140 ·
 * 0 = under 30 or over 140, or capitals only, or no punctuation.
 *
 * Counting words is deterministic work, so the model never does it
 * (CLAUDE.md rule 3). A "word" is a run of non-space characters that contains
 * a letter or a digit, so a stray "-" or "…" on its own doesn't count.
 *
 * Only the Form band is decided here. Content, Email Conventions,
 * Organization, Vocabulary, Grammar and Spelling need the AI marking, which is
 * not built yet; this file never invents a score for them.
 */

/** The longest email the answer box accepts (characters). Far above any real answer. */
export const EMAIL_MAX_CHARS = 3000;

/** What students are told to aim for (the question wording); full Form marks start at FORM_FULL_MIN. */
export const EMAIL_AIM_MIN = 80;
export const EMAIL_AIM_MAX = 120;

export const FORM_FULL_MIN = 50;
export const FORM_FULL_MAX = 120;

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export type FormBand = 0 | 1 | 2;

export interface EmailFormResult {
  wordCount: number;
  band: FormBand;
  /** Out of 2. */
  maxScore: 2;
  /** Why the band was given, in words a student can act on. */
  reason: string;
}

const HAS_PUNCTUATION = /[.,!?;:]/;

export function scoreEmailForm(text: string): EmailFormResult {
  const wordCount = countWords(text);
  const letters = text.match(/\p{L}/gu) ?? [];
  const capitalsOnly = letters.length > 0 && letters.every((letter) => letter === letter.toUpperCase() && letter !== letter.toLowerCase());

  if (wordCount === 0) return { wordCount, band: 0, maxScore: 2, reason: "No email was written." };
  if (capitalsOnly) return { wordCount, band: 0, maxScore: 2, reason: "The email is in capital letters only." };
  if (!HAS_PUNCTUATION.test(text)) return { wordCount, band: 0, maxScore: 2, reason: "The email has no punctuation." };

  if (wordCount >= FORM_FULL_MIN && wordCount <= FORM_FULL_MAX) {
    return { wordCount, band: 2, maxScore: 2, reason: `${wordCount} words is within the 50–120 word range.` };
  }
  if ((wordCount >= 30 && wordCount < FORM_FULL_MIN) || (wordCount > FORM_FULL_MAX && wordCount <= 140)) {
    return {
      wordCount,
      band: 1,
      maxScore: 2,
      reason: wordCount < FORM_FULL_MIN ? `${wordCount} words is a little short (full marks: 50–120).` : `${wordCount} words is a little long (full marks: 50–120).`,
    };
  }
  return {
    wordCount,
    band: 0,
    maxScore: 2,
    reason: wordCount < 30 ? `${wordCount} words is too short (under 30).` : `${wordCount} words is too long (over 140).`,
  };
}
