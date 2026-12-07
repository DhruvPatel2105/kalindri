import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EmailInput } from "./EmailInput";

const props = {
  scenario: "You write to your manager about saving energy.",
  bulletPoints: ["Turning off the lights", "Shutting down computers", "Heating"],
  recipient: "Mrs Smith, the manager",
  register: "formal" as const,
};

describe("EmailInput", () => {
  it("shows the task, the three bullet points, who it is to and the word aim", () => {
    render(<EmailInput {...props} value="" onChange={() => {}} />);
    expect(screen.getByText(/saving energy/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText(/Mrs Smith/)).toBeInTheDocument();
    expect(screen.getByText(/Aim for 80–120 words/)).toBeInTheDocument();
  });

  it("counts words live", () => {
    const { rerender } = render(<EmailInput {...props} value="" onChange={() => {}} />);
    expect(screen.getByText("Words: 0")).toBeInTheDocument();
    rerender(<EmailInput {...props} value={"Dear Mrs Smith,\nI would like to suggest three ideas."} onChange={() => {}} />);
    expect(screen.getByText("Words: 10")).toBeInTheDocument();
  });

  it("reports typing", async () => {
    const onChange = vi.fn();
    render(<EmailInput {...props} value="" onChange={onChange} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Your email" }), "H");
    expect(onChange).toHaveBeenLastCalledWith("H");
  });

  it("blocks pasting and drops into the box, and turns the browser's spell-check off", () => {
    render(<EmailInput {...props} value="" onChange={() => {}} />);
    const box = screen.getByRole("textbox", { name: "Your email" });
    expect(box).toHaveAttribute("spellcheck", "false");
    expect(box).toHaveAttribute("autocorrect", "off");
    expect(fireEvent.paste(box, { clipboardData: { getData: () => "pasted text" } })).toBe(false); // default prevented
    expect(fireEvent.drop(box)).toBe(false);
  });

  it("stops the context menu on the scenario text", () => {
    render(<EmailInput {...props} value="" onChange={() => {}} />);
    expect(fireEvent.contextMenu(screen.getByText(/saving energy/))).toBe(false);
  });

  it("can be disabled while a test is being submitted", () => {
    render(<EmailInput {...props} value="x" onChange={() => {}} disabled />);
    expect(screen.getByRole("textbox", { name: "Your email" })).toBeDisabled();
  });
});
