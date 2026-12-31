import { describe, expect, it } from "vitest";

import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import {
  fromEarlierShift,
  morningNumbersState,
  windowInShift,
} from "@/components/ward-management/ward/ward-shift-decisions";

/** REG-89 (D-702): decisions belong to the shift they fell due in (7 am, 3 pm and 11 pm changes). */
const at = (hour: number, minute = 0, day = 0) => day * MINUTES_PER_DAY + hour * 60 + minute;
const DUE = 9 * 60 + 30;

describe("morning bed numbers by shift", () => {
  it.each([
    ["day, before the time", at(8), "due"],
    ["day, after the time", at(10), "overdue"],
    ["last minute of the day shift", at(14, 59), "overdue"],
    ["first minute of the evening shift", at(15), "earlier"],
    ["night, before midnight", at(23, 30), "earlier"],
    ["night, after midnight", at(2, 0, 1), "missed"],
    ["the next day shift", at(7, 0, 1), "due"],
  ])("unconfirmed: %s", (_when, now, expected) => {
    expect(morningNumbersState(undefined, DUE, now)).toBe(expected);
  });

  it("reads a confirmation for its own day only", () => {
    expect(morningNumbersState(at(9), DUE, at(16))).toBe("confirmed");
    expect(morningNumbersState(at(9), DUE, at(2, 0, 1))).toBe("later");
    expect(morningNumbersState(at(9), DUE, at(10, 0, 1))).toBe("overdue");
  });
});

it("a decision is from the earlier shift only when it came before this one began", () => {
  expect(fromEarlierShift(at(14, 59), at(16))).toBe(true);
  expect(fromEarlierShift(at(15), at(16))).toBe(false);
  expect(fromEarlierShift(at(23, 10), at(2, 0, 1))).toBe(false);
  expect(fromEarlierShift(undefined, at(16))).toBe(false);
});

it("a window belongs to every shift its hours reach", () => {
  expect(windowInShift(14 * 60, 18 * 60, at(8))).toBe(true);
  expect(windowInShift(14 * 60, 18 * 60, at(16))).toBe(true);
  expect(windowInShift(7 * 60, DUE, at(16))).toBe(false);
  expect(windowInShift(7 * 60, DUE, at(2, 0, 1))).toBe(false);
});
