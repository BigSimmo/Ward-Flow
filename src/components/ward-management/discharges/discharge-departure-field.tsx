"use client";

// The discharge sheet's "Going to" choice for a confirmed release (A4-21), moved out of
// discharge-board.tsx, and item 18's transport question beside it. While the release still has
// transport outstanding the sheet asks, as the ward board does, whether the person is still
// waiting for it, so someone leaving the ward to wait on site lands on the ward's Waiting for
// transport list. Nothing is chosen until the person answers; someone who did not return is not
// on site, so it is never asked for them.
import { departureNeedsPaperAuthority, type DepartureEntry } from "@/components/ward-management/ward-discharge-records";
import { PAPER_FIRST_ELSEWHERE } from "@/components/ward-management/ward/ward-already-left-choice";
import { asksReceivingWard, useDepartureChoice } from "@/components/ward-management/ward/ward-departure-choice";
import { useState } from "react";
import { Button, Checkbox, Field, Menu, Segmented, Select } from "@/components/wf";
import { LEAVING_DESTINATIONS, type LeavingDestination } from "@/components/ward-management/ward-admissions";
import type { BedRelease } from "@/components/ward-management/ward-model-bed-release";
import {
  leftWardAllowedFor,
  releaseTransportPending,
  transportPendingFor,
} from "@/components/ward-management/ward-left-ward";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { departureFloor } from "@/components/ward-management/ward-entered-late";
import { useEnteredLateField } from "@/components/ward-management/ward-entered-late-field";
import pageStyles from "./discharges-third-edition.module.css";

const TRANSPORT_ITEMS: { id: "" | "waiting" | "collected"; label: string }[] = [
  { id: "waiting", label: "Still waiting" },
  { id: "collected", label: "Gone with transport" },
];

/**
 * The fields, and the answer to pass to `recordWardDeparture`. `release` is the confirmed release
 * the sheet can record a departure for, or undefined when it cannot.
 */
export function useDischargeDepartureField(
  release: BedRelease | undefined,
  destination: LeavingDestination | "",
  setDeparture: (choice: { releaseId: string; destination: LeavingDestination }) => void,
) {
  const [answer, setAnswer] = useState<{ releaseId: string; waiting: boolean } | null>(null);
  // FE-50: "Bed ready now" (Q5, D-330), as in the ward's own box: unticked for each person and each opening.
  const [readyFor, setReadyFor] = useState<string | null>(null);
  if (readyFor !== null && readyFor !== release?.id) setReadyFor(null);
  const { admissions, patients, movements, plannedAdmissions } = useWardFlowSelect(
    "admissions",
    "patients",
    "movements",
    "plannedAdmissions",
  );
  // The same reading as the ward board and the reducer: the stay's own hold-up counts too.
  const stay = release ? admissions.find((admission) => admission.id === release.admissionId) : undefined;
  // D-339 item 3: the real time they left may be typed.
  const late = useEnteredLateField("ward-discharge-departure-happened-at", release?.id, departureFloor(stay));
  // Q27e (26 Dec 2026): an involuntary stay waits for its paper, or a reason when they have already left.
  const leaving = useDepartureChoice(stay, destination || null, "ward-discharge-departure");
  const needsPaperFor = (next: LeavingDestination) =>
    stay !== undefined && departureNeedsPaperAuthority({ patients, movements, plannedAdmissions }, stay, next);
  if (!release)
    return {
      field: null,
      unanswered: false,
      awaitingTransport: false,
      bedReadyNow: false,
      asksFor: () => false,
      late: {} as DepartureEntry,
      needsPaperFor: () => false,
      lateBlock: undefined,
    };
  const pending = stay ? transportPendingFor(stay, [release]) : releaseTransportPending(release);
  // F-45: nothing is asked about transport until a destination is chosen.
  const asks = pending && destination !== "" && leftWardAllowedFor(destination);
  const waiting = asks && answer?.releaseId === release.id ? answer.waiting : undefined;
  const bedReadyNow = waiting !== true && readyFor === release.id;
  const field = (
    <>
      <Field label="Going to" className={pageStyles.departDest}>
        <Select
          aria-label="Where are they going?"
          data-testid="ward-discharge-departure-destination"
          value={destination}
          onChange={(event) =>
            setDeparture({ releaseId: release.id, destination: event.target.value as LeavingDestination })
          }
        >
          <option value="">Choose…</option>
          {LEAVING_DESTINATIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
      {asks ? (
        <div className={pageStyles.departDest} data-testid="ward-discharge-departure-transport">
          {/* Kit radio choices, named by the group's own label; the line above is what is read. */}
          <p aria-hidden="true">Has their transport come?</p>
          <Segmented
            label="Has their transport come?"
            items={TRANSPORT_ITEMS}
            value={waiting === undefined ? "" : waiting ? "waiting" : "collected"}
            onChange={(choice) => setAnswer({ releaseId: release.id, waiting: choice === "waiting" })}
          />
        </div>
      ) : null}
      {leaving.field ? <div className={pageStyles.departDest}>{leaving.field}</div> : null}
      <div className={pageStyles.departDest}>{late.field}</div>
      <div className={pageStyles.departDest} data-testid="ward-discharge-departure-bed">
        {waiting === true ? null : (
          <Checkbox
            label="Bed ready now"
            aria-describedby="ward-discharge-departure-bed-line"
            checked={bedReadyNow}
            onChange={(event) => setReadyFor(event.target.checked ? release.id : null)}
          />
        )}
        <p id="ward-discharge-departure-bed-line" className={pageStyles.departBedLine}>
          {waiting === true
            ? "The bed is ready now."
            : bedReadyNow
              ? "The bed is ready."
              : "The bed goes to Being made ready."}
        </p>
      </div>
    </>
  );
  return {
    field,
    late: { ...late.entry, ...leaving.entry },
    lateBlock: leaving.held ? PAPER_FIRST_ELSEWHERE : late.block,
    needsPaperFor,
    unanswered: destination === "" || (asks && waiting === undefined),
    awaitingTransport: waiting === true,
    bedReadyNow,
    /** Audit three #32: whether choosing `next` would still leave the transport question to answer. */
    asksFor: (next: LeavingDestination) => (pending && leftWardAllowedFor(next)) || asksReceivingWard(next),
  };
}

/**
 * The drawer's Record discharge. With no destination it asks where in place (Audit three #32);
 * choosing one records it with Undo, unless the transport question is still to answer in the body.
 * With a destination it is a plain button, disabled with its reason until the transport answer is in.
 */
export function DischargeRecordDeparture({
  variant,
  destination,
  departure,
  onChoose,
  onRecord,
}: {
  variant: "pri" | "sec";
  destination: LeavingDestination | "";
  departure: Pick<
    ReturnType<typeof useDischargeDepartureField>,
    "unanswered" | "awaitingTransport" | "asksFor" | "lateBlock"
  >;
  onChoose: (destination: LeavingDestination) => void;
  onRecord: (destination: LeavingDestination, awaitingTransport: boolean) => void;
}) {
  const className = variant === "pri" ? pageStyles.drawerPrimary : undefined;
  if (destination === "") {
    return (
      <Menu
        label="Where are they going?"
        align="end"
        items={[
          { kind: "heading", id: "where", label: "Where are they going? Nothing is recorded until you choose." },
          ...LEAVING_DESTINATIONS.map((option) => ({
            id: option.id,
            label: option.label,
            onSelect: () => onChoose(option.id),
          })),
        ]}
        trigger={(props) => (
          <Button {...props} variant={variant} className={className} data-testid="ward-discharge-record-departure">
            Record discharge
          </Button>
        )}
      />
    );
  }
  return (
    <Button
      variant={variant}
      className={className}
      data-testid="ward-discharge-record-departure"
      // #84: the kit disabled button and its reason, not a browser-disabled one.
      disabledReason={departure.unanswered ? "Say if their transport has come" : departure.lateBlock}
      onClick={() => {
        if (departure.unanswered || departure.lateBlock) return;
        onRecord(destination, departure.awaitingTransport);
      }}
    >
      Record discharge
    </Button>
  );
}
