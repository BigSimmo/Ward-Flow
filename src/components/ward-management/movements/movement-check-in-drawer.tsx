"use client";

/**
 * Check in drawer (Josh's Note 7, mock-up approved 8 Nov 2026). "Check in" on a transport leg opens
 * this drawer over Movements instead of taking the coordinator to the Transport page. It records the
 * one step the leg waits on (on the way to collect, collected or arrived) with the same rules as Transport: the
 * same blocked reasons, the Form 4A and fit-to-travel check before Collected, the identity tick sent
 * with Collected, and Undo. Everything else stays on Transport, one link away.
 *
 * Simplification mock-up (26 Nov 2026): each step goes through the app's own Undo toast
 * (`useUndoableStep`), so the drawer no longer carries its own inline toast and Undo. Arrival no
 * longer asks "Check in at the ward?" first: Undo covers it (FLOW-5, Josh, 13 Dec 2026).
 */
import { useState } from "react";

import { Button, DrawerFacts, DrawerFootRow, PanelDrawer, StatusPill } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { TransportExceptionReason, Unit } from "@/components/ward-management/ward-model";
import { escortValue } from "@/components/ward-management/ward-model-movement-parts";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardShellPublic } from "@/components/ward-management/shell/ward-shell-public-context";
import { useAbsentCollect } from "@/components/ward-management/absent-collect-dialog";
import { TransportExceptionDialog } from "@/components/ward-management/transport-exception-dialog";
import { collectionGaps, transportOrderFactWords } from "@/components/ward-management/ward-transport-checks";
import {
  arrivedBlockedReason,
  collectedBlockedReason,
  enRouteBlockedReason,
  officerLeg,
} from "@/components/ward-management/officer/officer-screen-helpers";
import { crewLimitFor } from "@/components/ward-management/officer/officer-crew-only";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { usePermit } from "@/components/ward-management/shell/use-permit";
import type { Change } from "@/components/ward-management/ward-permit";
import { edById } from "@/components/ward-management/ward-sites";
import { arrivalFloor, crewStepFloor } from "@/components/ward-management/ward-entered-late";
import { useEnteredLateField } from "@/components/ward-management/ward-entered-late-field";
import { transportRouteLabels } from "./movements-screen-helpers";
import { TRANSPORT_PROGRESS_STEPS } from "@/components/ward-management/ward-derivations-transport";
import s from "./movement-check-in-drawer.module.css";

type Step = { id: string; label: string; at?: Instant };

export function MovementCheckInDrawer({
  movementId,
  now,
  onClose,
}: {
  movementId: string | null;
  now: Instant;
  onClose: () => void;
}) {
  const { movements, units, patients, referrals, dispatch, rejections, dayZero } = useWardFlowSelect(
    "movements",
    "units",
    "patients",
    "referrals",
    "dispatch",
    "rejections",
    "dayZero",
  );
  // As on Transport: a desk following along (ED, ward, community) sees the step but may not take it,
  // and raises as itself so the reducer refuses it even if a control slips; anyone else is the crew.
  const access = useEffectiveWardAccess();
  const crewLimit = crewLimitFor(access);
  const actingRole: WardFlowRole = crewLimit ? (access.role as "ed" | "ward" | "community") : "officer";
  // The app's normal Undo toast: the step is dispatched, then the layout toast offers Undo.
  const routeRole = useRouteRole();
  const { run: runStep } = useUndoableStep({ dispatch, rejections, now, routeRole });
  const undoStep = (movementId: string) => (at: Instant) =>
    ({ type: "UNDO_TRANSPORT_STEP", role: actingRole, now: at, movementId }) as WardFlowEvent;
  const accessLifetime = useWardShellPublic()?.accessLifetime;
  const [identityChecked, setIdentityChecked] = useState<ReadonlySet<string>>(() => new Set());
  const [collectCheck, setCollectCheck] = useState(false);
  const absentCollect = useAbsentCollect("movement-check-in-collect-absent");

  // Item 31 (30 Nov 2026 rulings, Fable S1): only the receiving side records an arrival. A desk the
  // server's place rule would refuse for this journey (the sending side) is not offered the step.
  // The rule is a coordinator's place rule; a desk following along keeps its disabled step and reason.
  const arrivalPermit = usePermit({
    type: "PATIENT_ARRIVED",
    role: actingRole,
    movementId: movementId ?? "",
  } as Change);
  const arrivalHidden = access.role === "coordinator" && arrivalPermit.kind === "never";
  const movement = movementId ? movements.find((candidate) => candidate.id === movementId) : undefined;
  // D-339 item 3: the arrival step always offers the optional "It happened at". R2-50-01: after a
  // recorded outage the crew steps offer it too, for one done on paper. A new leg clears the box.
  const legNow = movement?.transport ? officerLeg(movement.transport) : undefined;
  const late = useEnteredLateField(
    "movement-check-in-happened-at",
    `${movementId}:${legNow ?? ""}`,
    legNow === "Collected" ? arrivalFloor(movement) : crewStepFloor(movement),
    { afterOutageOnly: legNow !== "Collected" },
  );
  const lateTime = late.happenedAt === undefined ? {} : { happenedAt: late.happenedAt };
  if (!movement) return null;

  const info = resolveSubjectPatient(movement, { patients, referrals, movements });
  const who = info.patient ? info.formalName : undefined;
  const name = who ?? "Not recorded";
  const unit: Unit | undefined = movement.acceptedUnitId
    ? units.find((candidate) => candidate.id === movement.acceptedUnitId)
    : undefined;
  const { originLabel, destinationLabel } = transportRouteLabels(movement, units);
  const originEd = edById(movement.originEdId);
  // The same short route as the transport row the coordinator just pressed (site code, then the unit).
  const route = `${originEd ? `${originEd.siteCode} ED` : originLabel} to ${destinationLabel}`;
  const job = movement.transport;
  const identityKey = JSON.stringify([accessLifetime, movement.id, job?.id]);
  const identityTicked = identityChecked.has(identityKey);

  const recordCollected = (exception?: { gaps: ReturnType<typeof collectionGaps>; reason: TransportExceptionReason }) =>
    runStep(
      {
        type: "PATIENT_COLLECTED",
        role: actingRole,
        now,
        movementId: movement.id,
        ...(exception ? { exception } : {}),
        ...(identityTicked ? { identityChecked: true as const } : {}),
        ...lateTime,
      } as WardFlowEvent,
      { success: `Patient collected for ${name}. In transit`, who: name, undo: undoStep(movement.id) },
    );

  const leg = job ? officerLeg(job) : undefined;
  const step =
    leg === "Accepted"
      ? {
          verb: "On the way to collect",
          heading: "Record the crew leaving to collect",
          blocked: enRouteBlockedReason(movement, who) ?? late.block,
          run: () =>
            runStep(
              { type: "TRANSPORT_EN_ROUTE", role: actingRole, now, movementId: movement.id, ...lateTime },
              { success: `Transport on the way to collect ${name}`, who: name, undo: undoStep(movement.id) },
            ),
        }
      : leg === "On the way to collect"
        ? {
            verb: "Record collected",
            heading: "Record the patient collected",
            blocked: collectedBlockedReason(movement, who, identityTicked) ?? late.block,
            run: () =>
              absentCollect.askFirst(movement, () => {
                if (collectionGaps(movement, units).length > 0) {
                  setCollectCheck(true);
                  return;
                }
                void recordCollected();
              }),
          }
        : leg === "Collected" && !job?.diversion && !arrivalHidden
          ? {
              verb: "Record check-in",
              heading: `Check in at ${destinationLabel}`,
              blocked: arrivedBlockedReason(movement, unit, who) ?? late.block,
              // FLOW-5 (Josh, 13 Dec 2026): arrival is routine, so no second "Check in at the ward?"
              // confirm; the app's Undo toast is the safety net.
              run: async () => {
                const lateEntry = late.entry;
                await runStep(
                  {
                    type: "PATIENT_ARRIVED",
                    role: actingRole,
                    now,
                    movementId: movement.id,
                    ...lateEntry,
                  } as WardFlowEvent,
                  {
                    success: `Arrival recorded for ${name}`,
                    who: name,
                    undo: undoStep(movement.id),
                    // Audit three #13: the drawer closes once the arrival is recorded; the toast keeps Undo.
                    onAccepted: onClose,
                  },
                );
              },
            }
          : undefined;
  const next = step && crewLimit ? { ...step, blocked: crewLimit } : step;
  // Note 7 polish (9 Nov 2026): the leg's state as a small tag beside the name, and the four facts a
  // crew checks before moving the patient, read from the record ("Not recorded" when missing).
  const delivered = job?.arrivedAt !== undefined;
  const legLabel = delivered ? "Delivered" : job?.diversion ? "Diverted" : leg;
  // Review R3: the one paperwork rule decides the order fact, with its "rule not signed" words.
  // D-332 item 8: a recorded order whose typed end time has passed says "Form 4C ended 3:42 pm".
  const order = transportOrderFactWords(movement, units, now, dayZero);
  const facts = [
    { id: "provider", label: "Provider", value: job?.provider ?? "Not recorded" },
    {
      id: "escort",
      label: "Escort",
      value: job?.escortRequired === undefined ? "Not recorded" : escortValue(job),
    },
    { id: "order", label: "Transport order", value: order },
    {
      id: "fit",
      label: "Fit to travel",
      value: movement.medicalClearance?.cleared === true ? "Cleared" : "Not recorded",
    },
  ];

  const steps: Step[] = TRANSPORT_PROGRESS_STEPS.map(({ id, label, at }) => ({ id, label, at: job?.[at] }));
  const firstOpen = steps.findIndex((entry) => entry.at === undefined);

  return (
    <>
      <PanelDrawer
        open
        onClose={onClose}
        eyebrow="Record transport step"
        title={name}
        tag={
          legLabel ? (
            <StatusPill tone={delivered ? "success" : next?.blocked ? "warning" : "info"} size="sm">
              {legLabel}
            </StatusPill>
          ) : undefined
        }
        subtitle={route}
        testId="movement-check-in-drawer"
        foot={
          next ? (
            <DrawerFootRow>
              <Button variant="pri" size="md" disabled={Boolean(next.blocked)} onClick={() => next.run()}>
                {next.verb}
              </Button>
            </DrawerFootRow>
          ) : undefined
        }
      >
        <div className={s.body}>
          <ol className={s.track} aria-label="Transport steps">
            {steps.map((entry, index) => (
              <li
                key={entry.id}
                data-state={entry.at !== undefined ? "done" : index === firstOpen ? "current" : "todo"}
              >
                <i aria-hidden="true" />
                <span>{entry.label}</span>
                <b>{entry.at !== undefined ? formatInstantWithDay(entry.at, now) : "–"}</b>
              </li>
            ))}
          </ol>

          <DrawerFacts items={facts} className={s.facts} />

          {next ? (
            <section className={s.next} aria-label="Next step">
              {leg === "On the way to collect" ? <span className={s.label}>Next step</span> : null}
              <h3 className={s.heading}>{next.heading}</h3>
              {absentCollect.mark(movement, s.blocked)}
              {next.verb === "Record check-in" ? (
                <p className={s.note}>Check the wristband matches before you record it.</p>
              ) : null}
              {late.field}
              {leg === "On the way to collect" ? (
                <label className={s.check}>
                  <input
                    type="checkbox"
                    checked={identityTicked}
                    onChange={() =>
                      setIdentityChecked((current) => {
                        const nextSet = new Set(current);
                        if (nextSet.has(identityKey)) nextSet.delete(identityKey);
                        else nextSet.add(identityKey);
                        return nextSet;
                      })
                    }
                  />
                  Identity checked with the sending team (name, UMRN {info.umrn})
                </label>
              ) : null}
              {next.blocked ? <p className={s.blocked}>{next.blocked}</p> : null}
            </section>
          ) : (
            <p className={s.blocked}>
              {job?.arrivedAt !== undefined
                ? "Delivered. The receiving ward confirms the arrival."
                : "Nothing to record here. Open the job on Transport for its full record."}
            </p>
          )}
        </div>
      </PanelDrawer>
      {absentCollect.dialog}
      {collectCheck ? (
        <TransportExceptionDialog
          open
          who={name}
          action="Collected"
          gaps={collectionGaps(movement, units)}
          onClose={() => setCollectCheck(false)}
          onConfirm={(reason) => {
            recordCollected({ gaps: collectionGaps(movement, units), reason });
            setCollectCheck(false);
            return true;
          }}
          testId="movement-check-in-collect-check"
        />
      ) : null}
    </>
  );
}
