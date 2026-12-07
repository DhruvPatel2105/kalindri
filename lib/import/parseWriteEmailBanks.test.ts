import { describe, expect, it } from "vitest";

import { mapEmailBank, mapEmailQuestion, writeEmailFileSchema, type WriteEmailFileQuestion } from "./parseWriteEmailBanks";

const q = (over: Partial<WriteEmailFileQuestion> = {}): WriteEmailFileQuestion => ({
  number: 1,
  scenario: "You write to your manager about saving energy.",
  bullet_points: ["Turning off the lights", "Shutting down computers", "Heating"],
  recipient: "Mrs Smith, the manager",
  register: "formal",
  inferred: ["recipient"],
  ...over,
});

describe("mapEmailQuestion", () => {
  it("builds the payload, keeps the wording, defaults the time limit to 9 minutes and needs no model answer", () => {
    const r = mapEmailQuestion(q({ scenario: "  Keep this wording.  " }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.payload.scenario).toBe("Keep this wording.");
      expect(r.value.payload.bullet_points).toHaveLength(3);
      expect(r.value.payload.time_limit_seconds).toBe(540);
      expect(r.value.payload.model_answer).toBeUndefined();
      expect(r.value.inferred).toEqual(["recipient"]);
    }
  });

  it("rejects anything but exactly three bullet points", () => {
    expect(mapEmailQuestion(q({ bullet_points: ["a", "b"] })).ok).toBe(false);
    expect(mapEmailQuestion(q({ bullet_points: ["a", "b", "c", "d"] })).ok).toBe(false);
  });

  it("rejects blank or repeated bullets, a blank scenario or recipient", () => {
    expect(mapEmailQuestion(q({ bullet_points: ["a", "  ", "c"] })).ok).toBe(false);
    expect(mapEmailQuestion(q({ bullet_points: ["Music", "music", "Games"] })).ok).toBe(false);
    expect(mapEmailQuestion(q({ scenario: "   " })).ok).toBe(false);
    expect(mapEmailQuestion(q({ recipient: "  " })).ok).toBe(false);
  });
});

describe("mapEmailBank / file schema", () => {
  it("lists problems per question and flags a repeated number", () => {
    const { questions, problems } = mapEmailBank("primaryBank", [q(), q({ number: 1 }), q({ number: 2, bullet_points: ["a", "b", "c", "d"] as unknown as [string, string, string] })]);
    expect(questions).toHaveLength(1);
    expect(problems.map((p) => p.number)).toEqual([1, 2]);
  });

  it("accepts the file's shape and rejects a bad register", () => {
    expect(writeEmailFileSchema.safeParse({ primaryBank: [q()], secondaryBank: [], _comment: "x" }).success).toBe(true);
    expect(writeEmailFileSchema.safeParse({ primaryBank: [{ ...q(), register: "casual" }], secondaryBank: [] }).success).toBe(false);
    expect(writeEmailFileSchema.safeParse({ primaryBank: [] }).success).toBe(false);
  });
});
