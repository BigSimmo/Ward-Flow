"use client";

import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useRef, useState } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { EdWaitStep } from "@/components/ward-management/ward-ed-wait-steps";
import type { Movement } from "@/components/ward-management/ward-model";

import { escalationCallText, lastEscalationCall } from "./escalation/escalation-calls";
import { interimPlanOf } from "./ward-interim-plan";
import styles from "./escalation/escalation-call.module.css";

// The sheet loads on its own: the on-call directory it reads is not otherwise on the ED page, and
// the phone size limit for that page has no room for it in the first load.
const EscalationCallSheet = dynamic(
  withLoadRetry(() => import("./escalation/escalation-call-sheet").then((m) => m.EscalationCallSheet)),
);

/** Escalation calls (item 3, D-133): the last recorded outcome beside an ED wait step, "No answer 14:32". */
export function EscalationLastOutcome({
  movement,
  step,
  now,
}: {
  movement: Pick<Movement, "id" | "escalationCalls">;
  step: EdWaitStep["step"];
  now: Instant;
}) {
  const last = lastEscalationCall(movement, step);
  if (!last || last.planOwner) return null;
  return (
    <span className={styles.lastOutcome} data-testid={`ward-escalation-last-${movement.id}`}>
      {` · ${escalationCallText(last, now)}`}
    </span>
  );
}

const InterimPlanSheet = dynamic(
  withLoadRetry(() => import("./escalation/interim-plan-sheet").then((m) => m.InterimPlanSheet)),
);

/** Item 127 mock-up: the recorded interim plan beside Step 3, "Interim plan in place" then owner and time. */
export function InterimPlanInPlace({
  movement,
  now,
}: {
  movement: Pick<Movement, "id" | "escalationCalls">;
  now: Instant;
}) {
  const plan = interimPlanOf(movement);
  if (!plan) return null;
  return (
    <span className={styles.plan}>
      <span className={styles.planDone} data-testid={`ward-interim-plan-${movement.id}`}>
        Interim plan in place
      </span>
      <span className={styles.planOwner}>{escalationCallText(plan, now).replace("Interim plan in place, ", "")}</span>
    </span>
  );
}

/**
 * Escalation calls (item 3, D-133): a quiet "Who to call" link under an ED wait step that opens the
 * step's on-call contact, its number to copy, and the four outcomes.
 */
export function EscalationStepCall({
  movement,
  step,
  minutesInDepartment,
  patientName,
  now,
}: {
  movement: Pick<Movement, "id" | "originEdId" | "escalationCalls">;
  step: EdWaitStep["step"];
  minutesInDepartment: number;
  patientName: string;
  now: Instant;
}) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  // Item 127 mock-up: Step 3 records an interim plan instead of a call.
  const isPlan = step === 3;
  const planned = isPlan && interimPlanOf(movement) !== undefined;
  return (
    <>
      <button
        ref={opener}
        type="button"
        className={styles.trigger}
        aria-label={
          isPlan
            ? // The visible words lead the name so voice users can say what they see (axe label-content-name-mismatch).
              `${planned ? "Change" : "Record"} plan for ${patientName}, interim plan`
            : `Who to call for ${patientName}, Step ${step}`
        }
        data-testid={`ward-escalation-who-${movement.id}`}
        onClick={() => setOpen(true)}
      >
        {isPlan ? (planned ? "Change plan" : "Record plan") : "Who to call"}
      </button>
      {open && isPlan ? (
        <InterimPlanSheet
          open
          onClose={() => setOpen(false)}
          movement={movement}
          patientName={patientName}
          now={now}
          returnFocusRef={opener}
        />
      ) : open ? (
        <EscalationCallSheet
          open
          onClose={() => setOpen(false)}
          movement={movement}
          minutesInDepartment={minutesInDepartment}
          patientName={patientName}
          now={now}
          returnFocusRef={opener}
        />
      ) : null}
    </>
  );
}
