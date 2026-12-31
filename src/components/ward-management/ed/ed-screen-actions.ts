// The board row panels' submit handlers. Split out of `ed-screen.tsx` unchanged (fix list 2.5 and
// 9.6, 15 Oct 2026). A plain function, not a hook: `EdScreen` calls it after its early return, so
// `thisEdId` is the resolved department's own id, as it always was.
import type { useEdExaminationSave } from "./use-ed-examination-save";
import type { FormEvent } from "react";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowContextValue } from "@/components/ward-management/ward-flow-provider";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { TransportBookingSubmission } from "@/components/ward-management/transport/transport-booking-form";
import type { WardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { useEdRowPanels } from "./use-ed-screen-state";
import type { useEdRecordSave } from "./use-ed-record-save";
import type { EdEndingStep } from "./ed-screen-model";

export function edScreenActions({
  raise,
  thisEdId,
  recordEdEnding,
  submitExamination,
  submitLegalFormExpiry,
  recordSave,
  panels,
  onTransportBooked,
}: {
  raise: WardRaise;
  now: Instant;
  dayZero: WardFlowContextValue["dayZero"];
  thisEdId: string;
  /** Item 7 (D-330): a withdrawal is recorded as an ED step, so its toast offers Undo. */
  recordEdEnding?: (step: EdEndingStep) => void;
  submitExamination: ReturnType<typeof useEdExaminationSave>["submitExamination"];
  submitLegalFormExpiry: (
    event: FormEvent<HTMLFormElement>,
    movementId: string,
    currentDueAt: Instant | undefined,
  ) => void;
  recordSave: Pick<
    ReturnType<typeof useEdRecordSave>,
    "submitUrgencyChange" | "submitLegalStatusChange" | "submitReceiptCorrection"
  >;
  panels: ReturnType<typeof useEdRowPanels>;
  /** FE-33: says a transport booking saved, naming the person. */
  onTransportBooked?: (movementId: string) => void;
}) {
  const { setWithdrawOpenFor, closeTransportDialog } = panels;

  function confirmWithdrawReferral(movementId: string) {
    if (recordEdEnding) {
      recordEdEnding({ type: "WITHDRAW_REFERRAL", movementId, actingPlaceId: thisEdId });
    } else {
      raise("WITHDRAW_REFERRAL", { movementId, actingPlaceId: thisEdId });
    }
    setWithdrawOpenFor(undefined);
  }

  // A34: the shared booking form hands over a complete booking only. The popup stays open with its
  // answers until the save is accepted (audit 24-3 SV-2), and says why when it is not.
  function submitBookTransport(movementId: string, booking: TransportBookingSubmission, save: WardFormSave["submit"]) {
    save(
      () => raise("BOOK_TRANSPORT", { movementId, ...booking }),
      () => {
        closeTransportDialog();
        onTransportBooked?.(movementId);
      },
    );
  }

  return {
    submitExamination,
    confirmWithdrawReferral,
    submitLegalFormExpiry,
    submitBookTransport,
    ...recordSave,
  };
}
