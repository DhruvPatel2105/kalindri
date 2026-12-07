import { describe, expect, it } from "vitest";

import { countWords, scoreEmailForm } from "./emailForm";

const words = (n: number, text = "word") => Array.from({ length: n }, () => text).join(" ") + ".";

describe("countWords", () => {
  it("counts whitespace-separated words, ignoring blanks and lone symbols", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n  ")).toBe(0);
    expect(countWords("Dear Susan,\nThank you.")).toBe(4);
    expect(countWords("one - two … three")).toBe(3);
    expect(countWords("it's 5 o'clock")).toBe(3);
  });
});

describe("scoreEmailForm", () => {
  it("gives 2 for 50–120 words", () => {
    for (const n of [50, 80, 120]) expect(scoreEmailForm(words(n)).band).toBe(2);
  });

  it("gives 1 for 30–49 and 121–140 words", () => {
    for (const n of [30, 49, 121, 140]) expect(scoreEmailForm(words(n)).band).toBe(1);
  });

  it("gives 0 for under 30 and over 140 words", () => {
    for (const n of [1, 29, 141, 300]) expect(scoreEmailForm(words(n)).band).toBe(0);
  });

  it("gives 0 for capitals only, no punctuation, or nothing written, however long", () => {
    expect(scoreEmailForm(words(80, "HELLO")).band).toBe(0);
    expect(scoreEmailForm(words(80, "HELLO")).reason).toMatch(/capital/);
    expect(scoreEmailForm(Array.from({ length: 80 }, () => "word").join(" ")).band).toBe(0);
    expect(scoreEmailForm(Array.from({ length: 80 }, () => "word").join(" ")).reason).toMatch(/punctuation/);
    expect(scoreEmailForm("").band).toBe(0);
  });

  it("reports the count and a reason a student can act on", () => {
    const r = scoreEmailForm(words(45));
    expect(r.wordCount).toBe(45);
    expect(r.reason).toMatch(/short/);
    expect(scoreEmailForm(words(130)).reason).toMatch(/long/);
  });

  it("does not treat mixed case as capitals only", () => {
    expect(scoreEmailForm(words(80, "Hello")).band).toBe(2);
  });
});
