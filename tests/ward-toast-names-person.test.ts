// Item 91 (18 Dec 2026): every confirmation toast for a person's record names the person, on screen
// only (never in phone alert text, D-124, D-311). A step passes `who` and the shared helper writes
// "<Step> for <Name>". This guard fails when one of these patient-event toasts drops `who`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { stepToastTitle } from "@/components/ward-management/use-undoable-step";

const ROOT = "src/components/ward-management/";
const FILES = [
  "use-stay-step-undo.ts",
  "referrals/ward-referral-inbox.tsx",
  "referrals/use-referral-decision-undo.ts",
  "community/community-screen.tsx",
  "ed/use-ed-examination-save.ts",
  "movements/support-notification-checklist.tsx",
  "movements/movement-drawer.tsx",
  "legal-forms/legal-forms-screen.tsx",
];

describe("patient-event toasts name the person", () => {
  it("writes the person after the step", () => {
    expect(stepToastTitle("Referral accepted", "Doe, Jane")).toBe("Referral accepted for Doe, Jane");
  });

  it.each(FILES)("%s passes who beside every offered success text", (file) => {
    const lines = readFileSync(ROOT + file, "utf8").split("\n");
    const bare: number[] = [];
    lines.forEach((line, index) => {
      if (!/^\s*success: /u.test(line)) return;
      // The step object is a few lines long: `who` (or the name written into the text) sits within a few lines of `success`.
      const near = lines.slice(Math.max(0, index - 2), index + 4).join("\n");
      if (!/\bwho\b|nameOf\(/u.test(near)) bare.push(index + 1);
    });
    expect(bare, `success without who at lines ${bare.join(", ")}`).toEqual([]);
  });
});
