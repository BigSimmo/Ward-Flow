import { expect, it } from "vitest";
import { takeRecentUserInput } from "@/components/ward-management/recent-user-input";

it("reports real input once, then nothing until more input", () => {
  expect(takeRecentUserInput()).toBe(false);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  expect(takeRecentUserInput()).toBe(true);
  expect(takeRecentUserInput()).toBe(false);
  window.dispatchEvent(new Event("scroll"));
  expect(takeRecentUserInput()).toBe(true);
});
