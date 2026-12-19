"use client";

import { useState, type RefObject } from "react";

import { Button, Sheet, StateLine } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-event-roles";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { Movement } from "@/components/ward-management/ward-model";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";

import {
  ESCALATION_STEP_ROLE,
  INTERIM_PLAN_OWNERS,
  INTERIM_PLAN_OWNER_LABELS,
  escalationCallText,
  type InterimPlanOwner,
} from "./escalation-calls";
import { interimPlanOf } from "../ward-interim-plan";
import contact from "../staffing/staffing.module.css";
import styles from "./escalation-call.module.css";

/**
 * Item 127 mock-up: "Interim plan in place" for someone waiting over 24 hours (Step 3). The owner is
 * picked from a fixed list; nothing is pre-selected and no one is suggested (D-71). It records a fact
 * and gives no clinical advice.
 */
export function InterimPlanSheet({
  open,
  onClose,
  movement,
  patientName,
  now,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  movement: Pick<Movement, "id" | "escalationCalls">;
  patientName: string;
  now: Instant;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const access = useEffectiveWardAccess();
  const role = (EVENT_ROLE.RECORD_ESCALATION_CALL as readonly string[]).includes(access.role)
    ? (access.role as WardFlowRole)
    : null;
  const canRecord = useOptionalWardFlowSelect("dispatch") !== null && role !== null;
  const plan = interimPlanOf(movement);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Interim plan"
      placement="responsive-right"
      mobilePlacement="bottom"
      returnFocusRef={returnFocusRef}
      testId="ward-interim-plan-sheet"
    >
      <p className={contact.contactHead}>{patientName} · Waiting over 24 hours.</p>
      <p className={styles.last} data-testid="ward-interim-plan-last">
        {plan
          ? `Last recorded: ${escalationCallText(plan, now)} by ${WARD_FLOW_ROLE_LABELS[plan.by]}`
          : "No interim plan recorded."}
      </p>
      {canRecord && role !== null ? <PlanForm movementId={movement.id} role={role} /> : null}
    </Sheet>
  );
}

function PlanForm({ movementId, role }: { movementId: string; role: WardFlowRole }) {
  const raise = useWardRaise(role);
  const save = useWardFormSave(`interim-plan:${movementId}`);
  const [owner, setOwner] = useState<InterimPlanOwner>();
  const [done, setDone] = useState(false);
  return (
    <>
      <h3 className={styles.head}>Owner</h3>
      <div className={styles.ownerList} role="radiogroup" aria-label="Owner of the plan">
        {INTERIM_PLAN_OWNERS.map((value) => (
          <Button
            key={value}
            size="sm"
            variant={owner === value ? "pri" : "sec"}
            role="radio"
            aria-checked={owner === value}
            data-testid={`ward-interim-plan-owner-${value}`}
            onClick={() => {
              setDone(false);
              setOwner(value);
            }}
          >
            {INTERIM_PLAN_OWNER_LABELS[value]}
          </Button>
        ))}
      </div>
      <Button
        size="sm"
        variant="pri"
        data-testid="ward-interim-plan-record"
        disabledReason={owner === undefined ? "Pick an owner" : save.pending ? "Saving" : undefined}
        onClick={() => {
          if (owner === undefined) return;
          save.submit(
            () =>
              raise("RECORD_ESCALATION_CALL", {
                movementId,
                step: 3,
                roleCalled: ESCALATION_STEP_ROLE[3],
                outcome: "agreed_plan",
                planOwner: owner,
              }),
            () => setDone(true),
          );
        }}
      >
        Interim plan in place
      </Button>
      {save.error ? <StateLine kind="error" compact title={save.error} /> : null}
      {done ? (
        <span className={contact.status} role="status">
          Recorded: interim plan in place.
        </span>
      ) : null}
    </>
  );
}
