/**
 * THE NURSE IN CHARGE'S OWN ROWS (REG-31, BL-31 and PJ-13, 26 Dec 2026). Each is one amber row on the
 * shared task list, owned by the ward (`ward-alert-owners.ts`), and leaves when the ward records it.
 *
 * Morning numbers and missing discharge dates are about a ward, not a person. They are raised only for
 * the wards the signed-in desk runs (`ownWardIds`), so another ward's never reach this desk's bell.
 */
import { BedSingle, ClipboardList } from "lucide-react";

import { CLINICAL_VALUES, formatClinicalFigure } from "@/components/ward-management/ward-clinical-values";
import { formatInstant, type Instant } from "@/components/ward-management/ward-clock";
import type { InboxItem } from "@/components/ward-management/ward-derivations";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { ARRIVED_TO_CHECK_IN, deliveredAwaitingWard } from "@/components/ward-management/ward-stage-copy";
import { dischargeDatePromptSince, morningNumbersLateSince } from "@/components/ward-management/ward-own-reminders";

export type NurseInChargeSource = Pick<WardFlowState, "movements" | "units" | "configuration"> & {
  admissions?: readonly WardFlowState["admissions"][number][];
  /** The wards the signed-in ward desk runs. Left out on every other desk, which gets no ward rows. */
  ownWardIds?: readonly string[];
  morningRollupConfirmations?: WardFlowState["morningRollupConfirmations"];
};

const OWNER = "Nurse in charge";

/** One ward tab's address. Written here because the facade imports the file that reads this one. */
function wardTabHref(unitId: string, tab: "coming" | "decisions" | "out"): string {
  return `/bedchart/ward/${encodeURIComponent(unitId)}?tab=${tab}`;
}

function wardReminderItems(source: NurseInChargeSource, now: Instant): InboxItem[] {
  const own = source.ownWardIds;
  if (own === undefined) return [];
  return source.units
    .filter((unit) => own.includes(unit.id))
    .flatMap((unit): InboxItem[] => {
      const lateSince = source.morningRollupConfirmations && morningNumbersLateSince(source, unit.id, now);
      const undated = dischargeDatePromptSince(source.admissions ?? [], unit.id, now);
      const hours = formatClinicalFigure(
        CLINICAL_VALUES.noExpectedDatePrompt.value,
        CLINICAL_VALUES.noExpectedDatePrompt.unit,
      );
      return [
        ...(lateSince === undefined
          ? []
          : [
              {
                id: `${INBOX_CATEGORIES.morning_numbers_late.idPrefix}${unit.id}`,
                kind: INBOX_CATEGORIES.morning_numbers_late.kind,
                tone: "warning" as const,
                icon: ClipboardList,
                title: "Morning numbers not confirmed",
                detail: `Discharge and bed numbers were due ${formatInstant(lateSince)}.`,
                owner: OWNER,
                movementId: "",
                place: unit.name,
                href: wardTabHref(unit.id, "decisions"),
                dueAt: lateSince,
                since: lateSince,
              },
            ]),
        ...(undated === undefined
          ? []
          : [
              {
                id: `${INBOX_CATEGORIES.discharge_date_prompt.idPrefix}${unit.id}`,
                kind: INBOX_CATEGORIES.discharge_date_prompt.kind,
                tone: "warning" as const,
                icon: ClipboardList,
                title: "No expected discharge date",
                detail: `${undated.stays} ${undated.stays === 1 ? "stay" : "stays"} of ${hours} or more. Clears when a date is recorded.`,
                owner: OWNER,
                movementId: "",
                place: unit.name,
                href: wardTabHref(unit.id, "out"),
                since: undated.since,
              },
            ]),
      ];
    });
}

/** PJ-13: the crew has delivered the person and the ward has not confirmed the arrival. */
function arrivedNotCheckedInItems(source: Pick<NurseInChargeSource, "movements" | "units">): InboxItem[] {
  return source.movements.filter(deliveredAwaitingWard).map((movement) => {
    const arrivedAt = movement.transport!.arrivedAt!;
    const ward = source.units.find((unit) => unit.id === movement.acceptedUnitId)?.name ?? "The ward";
    return {
      id: `${INBOX_CATEGORIES.arrived_not_checked_in.idPrefix}${movement.id}`,
      kind: INBOX_CATEGORIES.arrived_not_checked_in.kind,
      tone: "warning" as const,
      icon: BedSingle,
      title: ARRIVED_TO_CHECK_IN,
      detail: `${movement.id} · ${ward} to confirm the arrival`,
      owner: OWNER,
      movementId: movement.id,
      ...(movement.acceptedUnitId ? { href: wardTabHref(movement.acceptedUnitId, "coming") } : {}),
      waitClock: "since arrived",
      waitFrom: arrivedAt,
      dueAt: arrivedAt,
      since: arrivedAt,
    };
  });
}

export function nurseInChargeItems(source: NurseInChargeSource, now: Instant): InboxItem[] {
  return [...arrivedNotCheckedInItems(source), ...wardReminderItems(source, now)];
}
