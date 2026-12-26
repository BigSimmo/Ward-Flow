"use client";

import { useState } from "react";
import { Button, Dialog, ListPicker, StateLine } from "@/components/wf";
import { formatInstantWithDay } from "../ward-clock";
import { useWardFlowClock } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { Patient } from "../ward-patients";
import {
  PLACE_WISHES,
  PLACE_WISH_LABEL,
  PLACE_WISH_SIDES,
  PLACE_WISH_SIDE_LABEL,
  type PlaceWish,
  type PlaceWishSide,
} from "../ward-place-wish-choices";
import { useRoleGate, useRouteRole } from "../ward-role-gate";
import { useWardFormSave } from "../use-ward-form-save";
import styles from "./patient-details-tab.module.css";

/**
 * "Where they want to be" (clinical sitting 26 Dec 2026, Q28g): the person's answer and the family's,
 * each from a list. It guides staff only; nothing sorts, matches or blocks a bed on it. A changed
 * answer keeps the one before it, and the earlier answer stays on view.
 */
export function PatientPlaceWishes({ patient }: { patient: Patient }) {
  const now = useWardFlowClock(0);
  const role = useRouteRole();
  const gate = useRoleGate({ patientId: patient.id })("RECORD_PLACE_WISH");
  const [side, setSide] = useState<PlaceWishSide | null>(null);
  return (
    <>
      <dl className={styles.facts} data-testid="ward-patient-place-wishes">
        {PLACE_WISH_SIDES.map((each) => {
          const wish = patient.placeWishes?.[each];
          const before = wish?.earlier?.at(-1);
          const verb = wish ? "Change" : "Add";
          return (
            <div className={styles.fact} key={each}>
              <dt>{PLACE_WISH_SIDE_LABEL[each]}</dt>
              <dd className={wish ? undefined : styles.missing} data-testid={`ward-patient-place-wish-${each}`}>
                <span>
                  {wish ? PLACE_WISH_LABEL[wish.choice] : "Not recorded"}
                  {wish ? <span className={styles.aside}> · {formatInstantWithDay(wish.at, now)}</span> : null}
                  {before ? <span className={styles.aside}> · Before: {PLACE_WISH_LABEL[before.choice]}</span> : null}
                </span>{" "}
                {gate.allowed ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSide(each)}
                    aria-label={`${verb}: ${PLACE_WISH_SIDE_LABEL[each]}, where they want to be`}
                    data-testid={`ward-patient-place-wish-add-${each}`}
                  >
                    {verb}
                  </Button>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
      {side ? <WishDialog key={side} patient={patient} side={side} role={role} onClose={() => setSide(null)} /> : null}
    </>
  );
}

function WishDialog({
  patient,
  side,
  role,
  onClose,
}: {
  patient: Patient;
  side: PlaceWishSide;
  role: ReturnType<typeof useRouteRole>;
  onClose: () => void;
}) {
  const raise = useWardRaise(role);
  const save = useWardFormSave(`${patient.id}-place-wish-${side}`);
  const current = patient.placeWishes?.[side]?.choice;
  const [choice, setChoice] = useState<PlaceWish | "">("");
  const refusal =
    choice === "" ? "Choose where they want to be" : choice === current ? "That is already recorded" : undefined;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Where they want to be"
      description={PLACE_WISH_SIDE_LABEL[side]}
      size="sm"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Save",
        loading: save.pending,
        disabledReason: refusal,
        onAction: () => {
          if (choice === "" || refusal) return;
          save.submit(() => raise("RECORD_PLACE_WISH", { patientId: patient.id, side, choice }), onClose);
        },
      }}
      data-testid="ward-patient-place-wish-dialog"
    >
      <ListPicker
        label={PLACE_WISH_SIDE_LABEL[side]}
        placeholder="Choose from the list"
        value={choice === "" ? null : choice}
        onChange={(next) => setChoice(PLACE_WISHES.find((wish) => wish === next) ?? "")}
        options={PLACE_WISHES.map((wish) => ({ value: wish, label: PLACE_WISH_LABEL[wish] }))}
        disabled={save.pending}
        required
        testId="ward-patient-place-wish-choice"
      />
      {save.error ? (
        <StateLine kind="error" compact data-testid="ward-patient-place-wish-failure" title={save.error} />
      ) : null}
    </Dialog>
  );
}
