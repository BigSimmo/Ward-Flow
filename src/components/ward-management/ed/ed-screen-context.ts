// Everything the ED screen's sections read, in one object. `EdScreen` builds it once per render from
// the records, its hooks and its derivations, and hands it to each section (fix list 2.5 and 9.6,
// 15 Oct 2026). A type only: nothing here runs.
import type { FormEvent } from "react";
import type { createReadmissionIndex } from "@/components/ward-management/ward-readmission";
import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowContextValue } from "@/components/ward-management/ward-flow-provider";
import type { WardRaise } from "@/components/ward-management/ward-flow-raise";
import type { edById, siteByCode } from "@/components/ward-management/ward-sites";
import type { After3EReason } from "@/components/ward-management/ward-legal-after-3e";
import type { EdEndingStep, EdStepEvent } from "./ed-screen-model";
import type { EndLegalForm } from "./ed-end-form";
import type { EdOutcome } from "@/components/ward-management/ward-model";
import type { edScreenActions } from "./ed-screen-actions";
import type { deriveEdScreen } from "./ed-screen-derivations";
import type { useEdInboxDecline } from "./use-ed-screen-decline";
import type { useEdBoardDrafts, useEdBoardView, useEdReferralDraft, useEdRowPanels } from "./use-ed-screen-state";
import type { useEdExpirySave } from "./use-ed-expiry-save";
import type { useEdRecordSave } from "./use-ed-record-save";
import type { useEdExaminationSave } from "./use-ed-examination-save";

type EdScreenRecords = {
  thresholds: DueSoonThresholds;
  movements: WardFlowContextValue["movements"];
  units: WardFlowContextValue["units"];
  referrals: WardFlowContextValue["referrals"];
  dayZero: WardFlowContextValue["dayZero"];
  dispatch: WardFlowContextValue["dispatch"];
  raise: WardRaise;
  registryPatients: WardFlowContextValue["patients"];
  now: Instant;
  readmissionIndex: ReturnType<typeof createReadmissionIndex>;
  accessTarget: number;
  holdLabel: string;
  department: NonNullable<ReturnType<typeof edById>>;
  site: ReturnType<typeof siteByCode>;
  thisEdId: string;
  isPhone: boolean;
  isTabletPortrait: boolean;
  boardTable: boolean;
  needsRailSlides: boolean;
  recordEdStep: (event: EdStepEvent) => void;
  /** Item 7 (D-330): "Left the department", "Record no referral" and "Withdraw referral", with Undo. */
  recordEdEnding?: (step: EdEndingStep) => void;
  /** Item 94 (D-471): Record outcome, after its second question, with the standard Undo (UNDO_ED_STEP). */
  recordEdOutcome: (movementId: string, outcome: EdOutcome) => void;
  /** Audit two #94: the "Record a form" sheet's save, with the form's written time, for the table's Form cell. */
  /** REG-139: records how a form ended, from the board. Optional only for the mock-up's own board. */
  endLegalForm?: EndLegalForm;
  saveWrittenForm: (input: {
    movementId: string;
    formCode: string;
    writtenAt: Instant;
    region?: "metro" | "country";
    after3EReason?: After3EReason;
  }) => boolean | string | Promise<boolean | string>;
  /**
   * Opens the patient page for a registry patient id, or the movement id where none is linked
   * (A12-04). Optional only because the redesign mock-up's board builds this context too and keeps
   * its forked sheet's own wiring; the live ED board always sets it.
   */
  openPatientPage?: (patientId: string) => void;
  submitReferral: (event: FormEvent<HTMLFormElement>) => void;
  referralFieldsDisabled?: boolean;
  referralSaveMessage?: string;
};

export type EdScreenContext = EdScreenRecords &
  ReturnType<typeof useEdReferralDraft> &
  ReturnType<typeof useEdBoardDrafts> &
  ReturnType<typeof useEdRowPanels> &
  ReturnType<typeof useEdBoardView> &
  ReturnType<typeof useEdInboxDecline> &
  ReturnType<typeof useEdExaminationSave> &
  ReturnType<typeof deriveEdScreen> &
  ReturnType<typeof edScreenActions> &
  ReturnType<typeof useEdExpirySave> &
  ReturnType<typeof useEdRecordSave>;
