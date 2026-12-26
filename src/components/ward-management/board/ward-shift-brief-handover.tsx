"use client";

import Link from "next/link";
import { useId } from "react";

import { useCarerCallbacksDue } from "@/components/ward-management/carer-callbacks";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { admittedOnAForm } from "@/components/ward-management/ward-legal-admitted";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { isConstantObservation } from "@/components/ward-management/ward-observation";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { Card, CardHead, buttonClass } from "@/components/wf";

import styles from "./ward-shift-summary.module.css";

/** People in this ward's beds on constant observation, and on a legal form in force. Counts only. */
export function shiftBriefHandoverCounts(
  unitId: string,
  admissions: readonly Admission[],
  movements: readonly Movement[],
): { constant: number; onForm: number } {
  const inBeds = admissions.filter((stay) => stay.unitId === unitId && stay.state === "occupied");
  return {
    constant: inBeds.filter((stay) => isConstantObservation(stay.observation)).length,
    onForm: admittedOnAForm(movements, inBeds).filter((movement) => currentLegalPosition(movement).inForce).length,
  };
}

/**
 * REG-306 (26 Dec 2026): the Shift brief is "One page for the next shift", so it counts who is on
 * constant observation, who is on a legal form and which carers want a call back. Handover has the
 * names. Counts only, so the paper carries no patient details (D-71).
 */
export function WardShiftBriefHandover({ unit, now }: { unit: Pick<Unit, "id">; now: Instant }) {
  const baseId = useId();
  const flow = useOptionalWardFlowSelect("admissions", "movements");
  const callbacks = useCarerCallbacksDue(now).filter((record) => record.unitId === unit.id).length;
  const canOpen = useCanOpenHref();
  if (!flow?.admissions || !flow.movements) return null;
  const { constant, onForm } = shiftBriefHandoverCounts(unit.id, flow.admissions, flow.movements);
  const facts = [
    { label: "Constant observation", value: constant, testId: "constant" },
    { label: "On a legal form", value: onForm, testId: "forms" },
    { label: "Carer call backs due", value: callbacks, testId: "callbacks" },
  ];
  return (
    <Card className={styles.card} aria-labelledby={`${baseId}-heading`} data-testid="ward-shift-brief-handover">
      <CardHead level={3} eyebrow id={`${baseId}-heading`} title="To hand over" />
      <dl className={styles.facts}>
        {facts.map((fact) => (
          <div key={fact.testId} data-testid={`ward-shift-brief-${fact.testId}`}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {canOpen("/bedchart/handover") ? (
        <div className={styles.toggle}>
          <Link href="/bedchart/handover" className={buttonClass({ variant: "ghost", size: "sm" })}>
            Open Handover
          </Link>
        </div>
      ) : null}
    </Card>
  );
}
