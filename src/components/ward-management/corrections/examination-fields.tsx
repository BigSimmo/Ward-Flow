"use client";

import { ListPicker } from "@/components/wf";
import type { Instant } from "../ward-clock";
import { EXAMINER_LABEL, EXAMINER_ROLES, type ExaminerRole } from "../ward-examination-record";

/** Clinical sitting 26 Dec 2026, Q28d: "Who examined" as a role. No name is asked for or kept. */
export function WhoExaminedField({
  value,
  onChange,
  testId,
}: {
  value: ExaminerRole | "";
  onChange: (value: ExaminerRole | "") => void;
  testId: string;
}) {
  return (
    <ListPicker
      label="Who examined"
      placeholder="Not recorded"
      value={value === "" ? null : value}
      onChange={(next) => onChange(EXAMINER_ROLES.find((role) => role === next) ?? "")}
      options={EXAMINER_ROLES.map((role) => ({ value: role, label: EXAMINER_LABEL[role] }))}
      testId={testId}
    />
  );
}

/** What the event carries: nothing at all while both are blank. */
export function examinedFrom(by: ExaminerRole | "", at: Instant | undefined) {
  if (by === "" && at === undefined) return {};
  return { examined: { ...(by === "" ? {} : { by }), ...(at === undefined ? {} : { at }) } };
}
