"use client";

/*
 * FLOW-15 (D-441 item 4, Josh, 14 Dec 2026, mock-up first): a booked transport's CAD number and ETA
 * are changed in place, before collection, in place of cancel and rebook. Closed, it is one quiet
 * "Change CAD number or ETA" button; open, the two boxes start filled with the booked values and
 * Save sends only what changed. Each accepted change is kept on the record, and the list under the
 * booking says "CAD number changed from X to Y". Everything else stays cancel and rebook.
 */
import { CAD_INPUT_PROPS } from "@/components/ward-management/ward-cad-number";
import { useCallback, useState } from "react";
import { Button, Field, ListPicker, TextInput } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import { formatInstant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { SaveFailedLine } from "@/components/ward-management/ward-save-failed-line";
import { useWardShellPublic } from "@/components/ward-management/shell/ward-shell-public-context";
import {
  BOOKABLE_TRANSPORT_PROVIDERS,
  type TransportJob,
} from "@/components/ward-management/ward-model-movement-parts";
import { amendEtaNeedsDay, amendSubmission, amendedEtaInstant, type AmendDraft } from "./transport-booking-amend-model";
import { wardScrollBehavior } from "@/components/ward-management/ward-scroll";
import { minutesFromTimeInput } from "@/components/ward-management/ward-transport-checks";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import styles from "./transport-booking-amend.module.css";

export function TransportBookingAmend({
  movementId,
  job,
  now,
  role,
  actingUnitId,
  unavailable,
  testId,
}: {
  movementId: string;
  job: Pick<TransportJob, "id" | "cadNumber" | "estimatedAt" | "provider">;
  now: Instant;
  /** The desk changing the booking, as it would book. */
  role: WardFlowRole;
  /** A ward names itself as the sending ward, as it does when booking. */
  actingUnitId?: string;
  /** Why this desk cannot change the booking here; the button is then not offered. */
  unavailable?: string;
  testId: string;
}) {
  const raise = useWardRaise(role);
  const lifetime = useWardShellPublic()?.accessLifetime;
  const scope = JSON.stringify([lifetime, movementId, job.id, role, actingUnitId ?? null]);
  const save = useWardFormSave(`${scope}:amend-booking`);
  const [draft, setDraft] = useState<(AmendDraft & { scope: string }) | null>(null);
  // REG-69: the form opens at the foot of the panel, so it is brought into view when it opens.
  const showForm = useCallback((form: HTMLDivElement | null) => {
    form?.scrollIntoView?.({ block: "nearest", behavior: wardScrollBehavior() });
  }, []);
  const open = draft !== null && draft.scope === scope;
  if (unavailable) return null;
  if (!open) {
    return (
      <Button
        size="sm"
        variant="sec"
        data-testid={`${testId}-open`}
        onClick={() =>
          setDraft({
            scope,
            base: { cadNumber: job.cadNumber, estimatedAt: job.estimatedAt, provider: job.provider },
            provider: job.provider,
            cad: job.cadNumber ?? "",
            eta: job.estimatedAt === undefined ? "" : formatInstant(job.estimatedAt),
          })
        }
      >
        Change booking
      </Button>
    );
  }
  const answer = amendSubmission(draft, job, now);
  const prefilledEta = draft.base?.estimatedAt === undefined ? "" : formatInstant(draft.base.estimatedAt);
  const etaEdited = draft.eta.trim() !== "" && draft.eta.trim() !== prefilledEta.trim();
  const bookedEta = draft.base?.estimatedAt;
  const dayAsked = etaEdited && amendEtaNeedsDay(draft.eta, now, bookedEta);
  const etaAt =
    etaEdited && (!dayAsked || draft.day) ? amendedEtaInstant(draft.eta, now, draft.day, bookedEta) : undefined;
  const hasCad = Boolean(job.cadNumber?.trim());
  return (
    <div className={styles.form} data-leave-form="" data-testid={testId} ref={showForm}>
      {/* Q36: the kit list picker, not a browser drop-down. A job on a provider outside the bookable
          list (an ambulance service) keeps it shown until changed. */}
      <ListPicker
        label="Who is collecting"
        testId={`${testId}-provider`}
        disabled={save.pending}
        required
        value={draft.provider ?? null}
        onChange={(value) => setDraft({ ...draft, provider: value ?? undefined })}
        options={[
          ...(draft.base?.provider !== undefined &&
          !(BOOKABLE_TRANSPORT_PROVIDERS as readonly string[]).includes(draft.base.provider)
            ? [draft.base.provider]
            : []),
          ...BOOKABLE_TRANSPORT_PROVIDERS,
        ].map((provider) => ({ value: provider, label: provider }))}
      />
      <div className={styles.row}>
        {hasCad ? (
          <Field label="CAD (dispatch) number">
            <TextInput
              data-testid={`${testId}-cad`}
              {...CAD_INPUT_PROPS}
              autoComplete="off"
              disabled={save.pending}
              value={draft.cad}
              onChange={(event) => setDraft({ ...draft, cad: event.target.value })}
            />
          </Field>
        ) : null}
        <Field
          label="Quoted ETA"
          // REG-69: a time that cannot be read says so here, not only on the greyed Save.
          error={
            etaEdited && !answer.ok && minutesFromTimeInput(draft.eta) === undefined
              ? `${draft.eta.trim()} is not a clock time. Type it like 2:40 pm or 14:40.`
              : undefined
          }
          help={etaAt !== undefined ? `Reads as ${formatInstantWithDay(etaAt, now)}` : "Type it like 2:40 pm or 14:40"}
        >
          <TextInput
            data-testid={`${testId}-eta`}
            autoComplete="off"
            inputMode="text"
            disabled={save.pending}
            value={draft.eta}
            onChange={(event) => setDraft({ ...draft, eta: event.target.value })}
          />
        </Field>
      </div>
      {dayAsked ? (
        <fieldset className={styles.day} data-testid={`${testId}-day`} disabled={save.pending}>
          <legend className={styles.dayLegend}>Today or tomorrow?</legend>
          <span className={styles.dayChoices}>
            {(["today", "tomorrow"] as const).map((day) => (
              <label key={day} className={styles.dayChoice}>
                <input
                  type="radio"
                  name={`${testId}-day`}
                  data-testid={`${testId}-day-${day}`}
                  value={day}
                  checked={draft.day === day}
                  onChange={() => setDraft({ ...draft, day })}
                />
                <span>{day === "today" ? "Today" : "Tomorrow"}</span>
              </label>
            ))}
          </span>
          <p className={styles.note}>That time has passed today.</p>
        </fieldset>
      ) : null}
      <p className={styles.note}>Each change is kept in this booking&apos;s history, with who made it and when.</p>
      <SaveFailedLine save={save} />
      <div className={styles.actions}>
        <Button size="sm" variant="ghost" data-testid={`${testId}-cancel`} onClick={() => setDraft(null)}>
          Cancel
        </Button>
        <Button
          size="sm"
          variant="pri"
          data-testid={`${testId}-save`}
          disabledReason={save.pending ? "Saving" : answer.ok ? undefined : answer.reason}
          reasonDisplay="tooltip"
          onClick={() => {
            if (!answer.ok) return;
            save.submit(
              () =>
                raise("AMEND_TRANSPORT_BOOKING", {
                  movementId,
                  ...answer.change,
                  ...(actingUnitId ? { actingUnitId } : {}),
                }),
              () => setDraft(null),
            );
          }}
        >
          Save changes
        </Button>
      </div>
    </div>
  );
}
