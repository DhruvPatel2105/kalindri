"use client";

import { countWords, EMAIL_AIM_MAX, EMAIL_AIM_MIN, EMAIL_MAX_CHARS } from "@/lib/writing/emailForm";

/**
 * Write Email answer box — controlled; `value` is the email as typed.
 *
 * Paste is switched off in the box, and the browser's spell-check and
 * auto-correct are OFF so the student's own spelling is what gets marked.
 * Selecting and right-clicking the scenario text is switched off too. These
 * are deterrents only — they stop casual copying and nothing more.
 */
export function EmailInput({
  scenario,
  bulletPoints,
  recipient,
  register,
  value,
  onChange,
  disabled,
}: {
  scenario: string;
  bulletPoints: string[];
  recipient: string;
  register: "formal" | "informal";
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const words = countWords(value);
  const inAim = words >= EMAIL_AIM_MIN && words <= EMAIL_AIM_MAX;

  return (
    <div className="flex flex-col gap-5">
      <div
        className="select-none rounded border-l-[3px] border-[#1f6f6b] bg-[#fafaf8] p-4 text-sm leading-relaxed text-[#1e2a2a]"
        onContextMenu={(event) => event.preventDefault()}
      >
        <p>{scenario}</p>
        <ul className="mt-3 list-disc pl-5">
          {bulletPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-[#7d8a88]">
          To: {recipient} · {register === "formal" ? "Formal" : "Informal"}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="email-answer" className="text-sm font-semibold text-[#1e2a2a]">
          Your email
        </label>
        <textarea
          id="email-answer"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.slice(0, EMAIL_MAX_CHARS))}
          onPaste={(event) => event.preventDefault()}
          onDrop={(event) => event.preventDefault()}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="sentences"
          autoComplete="off"
          rows={12}
          placeholder="Type your email here…"
          className="min-h-64 w-full resize-y rounded border border-[#cfccc2] bg-white px-4 py-3 text-base leading-relaxed text-[#1e2a2a] focus:border-[#1f6f6b] focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span aria-live="polite" className={`font-medium ${inAim ? "text-[#17544f]" : "text-[#5c6a68]"}`}>
            Words: {words}
          </span>
          <span className="text-[#7d8a88]">
            Aim for {EMAIL_AIM_MIN}–{EMAIL_AIM_MAX} words
          </span>
        </div>
      </div>
    </div>
  );
}
