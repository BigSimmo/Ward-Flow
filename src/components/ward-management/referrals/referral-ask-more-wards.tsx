"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  acceptsWaitingForBed,
  candidateReason,
  placementFit,
  readyBedsFor,
  referralEligibility,
  staleCountWords,
} from "@/components/ward-management/ward-eligibility";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { wardRaise } from "@/components/ward-management/ward-flow-raise";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import { dispatchPermission } from "@/components/ward-management/ward-role-permissions";
import {
  type Referral,
  type ReferralAddressing,
  type ReferralDestination,
  type Rejection,
  type Unit,
} from "@/components/ward-management/ward-model";
import { canAskMoreWards, isAwaitingAnswer, referralWithdrawn } from "@/components/ward-management/ward-referrals";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { byNetworkOrder } from "@/components/ward-management/ward-sites";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { referralClosedForFollowUp } from "./referral-owner-and-calls-model";
import ph from "./referral-match-phone.module.css";
import { readsLocked } from "@/components/ward-management/ward-choice-checks";

/**
 * Fix plan item 16 (D-76, mock-up version 2 locked in by Josh on 22 Oct 2026): the coordinator asks
 * more wards about an open community referral from the decision pane. The card lists every ward
 * asked and its answer, how many are waiting out of the cap, and one control. The list it opens is
 * in the network's fixed order and never ranked (D-71, REG-131); only a ward that fits can be ticked. While it is open the pane's
 * footer shows Cancel and Ask instead of Decline and Accept, so there is only one set of actions.
 */

type WardArm = ReferralAddressing & { destination: Extract<ReferralDestination, { kind: "psychiatric_ward" }> };

export type AskMoreWards = ReturnType<typeof useAskMoreWards>;

export function useAskMoreWards({
  referral,
  units,
  now,
  dispatch,
  rejections,
}: {
  referral: Referral;
  units: Unit[];
  now: Instant;
  dispatch: WardCommandDispatch;
  rejections: Rejection[];
}) {
  const configuration = useOptionalWardFlowSelect("configuration")?.configuration;
  const patientOf = usePatientOf();
  // H7 (D-210 (Josh, 14 Nov 2026)): the shared Ready, as ASK_MORE_WARDS checks it.
  const ready = useSharedReadyLookup();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [showReview, setShowReview] = useState(false);
  const [attemptedAt, setAttemptedAt] = useState<number | null>(null);
  // Audit 24-3 SV-3: the list and its ticks stay until the ask is accepted, with the reason if not.
  const save = useWardFormSave(referral.id);
  // Audit CS3-01: the open ward list is checked against the board it opened on, so another desk's
  // answer meanwhile is reported, not asked over. Not scoped to the card: its Ask button can sit in
  // a footer outside it.
  useHoldOpenForm(open);

  const wardArms = referral.destinations.filter(
    (addressing): addressing is WardArm => addressing.destination.kind === "psychiatric_ward",
  );
  const template = wardArms[0]?.destination;
  // The cap is the network's own setting, so outside a provider (some screen tests) there is no card.
  const cap = configuration?.parallelReferralCap ?? 0;
  // F-108 (A14-14): asking more wards is the coordinator's (`EVENT_ROLE.ASK_MORE_WARDS`). The card
  // raised it as the coordinator whatever the desk, so a ward desk could ask a fourth ward itself. It
  // is now raised as the desk's own role and left out where that role may never ask.
  const role = useRouteRole();
  // REG-114, BL-33 (Josh, 26 Dec 2026): no confirm step; the toast offers the usual Undo instead.
  const { offer: offerUndo } = useUndoableStep({ dispatch, rejections, now, routeRole: role });
  const roleMayAsk = dispatchPermission(role, "ASK_MORE_WARDS").allowed;
  // The engine's own preconditions, so the card never offers what ASK_MORE_WARDS would refuse.
  const applies =
    roleMayAsk &&
    configuration !== undefined &&
    canAskMoreWards(referral) &&
    template !== undefined &&
    wardArms.every((addressing) => addressing.destination.unitId !== undefined) &&
    referralClosedForFollowUp(referral) === undefined &&
    !referralWithdrawn(referral);
  const waiting = wardArms.filter((addressing) => isAwaitingAnswer(addressing)).length;
  const slots = Math.max(0, cap - waiting);

  const askedIds = new Set(wardArms.map((addressing) => addressing.destination.unitId));
  const unitsByWardId = new Map(units.map((unit) => [unit.id, unit]));
  const asked = wardArms.map((addressing) => ({
    addressing,
    unit: unitsByWardId.get(addressing.destination.unitId ?? ""),
  }));

  const others =
    applies && template
      ? units
          .filter((unit) => !askedIds.has(unit.id))
          .sort(byNetworkOrder)
          .map((unit) => {
            const verdict = referralEligibility(referral, { ...template, unitId: unit.id }, unit, now, ready);
            // H8: the shared classifier. A ward whose only failing check is an old bed count can
            // still be asked (ASK_MORE_WARDS agrees); it is listed with its age, never as a misfit.
            const { kind, gate } = placementFit(verdict);
            // The engine refuses a ward closed to admissions, so it is never offered as a fit.
            const fit = (kind === "fits" || kind === "stale_count") && !unit.isClosed;
            return {
              unit,
              fit,
              ready: readyBedsFor(unit, ready),
              ...(fit && kind === "stale_count" ? { stale: staleCountWords(unit, now) } : {}),
              // Q27d (clinical sitting 26 Dec 2026): the one "Locked" label, as on the patient page.
              ...(readsLocked(
                { security: template.secureBedNeeded ? "Secure" : "Open", legalStatus: referral.intake?.legalStatus },
                unit,
              )
                ? { locked: true }
                : {}),
              ...(!fit && (kind === "not_suitable" || unit.isClosed) ? { unsuitable: true } : {}),
              // D-328 (Josh, 1 Dec 2026): a full ward the person fits can be ticked and asked.
              ...(!fit && !unit.isClosed && acceptsWaitingForBed(verdict) ? { noBed: true } : {}),
              reason: unit.isClosed ? "Closed to admissions" : (gate?.detail ?? candidateReason(verdict)),
            };
          })
      : [];
  // Ticks come from every fitting ward, so a ward the search hides still counts and is still asked.
  const chosen = picked.filter((id) => others.some((row) => (row.fit || row.noBed) && row.unit.id === id));
  const q = query.trim().toLowerCase();
  const shown = others.filter((row) => !q || row.unit.name.toLowerCase().includes(q));
  const fits = shown.filter((row) => row.fit);
  const review = shown.filter((row) => !row.fit);

  const rejection =
    attemptedAt === null
      ? undefined
      : rejections
          .slice(attemptedAt)
          .findLast((entry) => entry.attempted === "ASK_MORE_WARDS" && entry.movementId === referral.id);

  // Each opening of the list is its own form: an answer to an ask from an earlier opening, after
  // Cancel, must not close and clear the ticks of the current one.
  const opening = useRef(0);
  function close() {
    opening.current += 1;
    save.clearError();
    setOpen(false);
    setPicked([]);
    setQuery("");
    setShowReview(false);
  }

  return {
    referral,
    applies,
    open,
    cap,
    waiting,
    slots,
    asked,
    fits,
    review,
    chosen,
    query,
    showReview,
    rejection,
    // A refusal this desk already lists as a rejection is said once, by that line.
    failure: rejection ? undefined : save.error,
    pending: save.pending,
    setQuery,
    setShowReview,
    start() {
      setAttemptedAt(null);
      setOpen(true);
    },
    close,
    toggle(unitId: string, on: boolean) {
      setPicked((current) => (on ? [...current, unitId] : current.filter((id) => id !== unitId)));
    },
    ask() {
      if (chosen.length === 0 || chosen.length > slots || save.pending) return;
      setAttemptedAt(rejections.length);
      const asked = opening.current;
      save.submit(
        () => wardRaise(dispatch, role, now)("ASK_MORE_WARDS", { referralId: referral.id, unitIds: chosen }),
        (outcome) => {
          // R-BEDS-12: the toast names the person, surname first, so a quick move between referrals is checked.
          const count = chosen.length;
          offerUndo(
            {
              success: `Asked ${count} ward${plural(count)}`,
              who: patientOf(referral).formalName,
              undo: (at) => ({ type: "UNDO_ASK_MORE_WARDS", role, now: at, referralId: referral.id }),
            },
            { completion: outcome },
          );
          if (opening.current === asked) close();
        },
      );
    },
  };
}

const plural = (n: number) => (n === 1 ? "" : "s");

/** The pane footer while the list is open: Cancel first and Ask second, as `.foot` expects. */
export function AskMoreWardsFoot({ ask }: { ask: AskMoreWards }) {
  const n = ask.chosen.length;
  // A ward can start waiting elsewhere while the list is open, so the ticks can outgrow the slots.
  const over = n > ask.slots;
  const reason =
    n === 0
      ? "Tick at least one ward that fits."
      : over
        ? `Only ${ask.slots} more can be waiting now.`
        : ask.pending
          ? "Still asking the wards ticked."
          : undefined;
  return (
    <>
      <Button variant="sec" size="md" type="button" data-testid="ward-referral-ask-cancel" onClick={ask.close}>
        Cancel
      </Button>
      <Button
        variant="pri"
        size="md"
        type="button"
        data-testid="ward-referral-ask-submit"
        disabledReason={reason}
        reasonDisplay="tooltip"
        onClick={reason ? undefined : ask.ask}
      >
        <span className={ph.ell}>
          {n === 0 ? `Pick up to ${ask.slots} ward${plural(ask.slots)}` : `Ask ${n} ward${plural(n)}`}
        </span>
      </Button>
    </>
  );
}
