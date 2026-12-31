import { UMRN_TO_ALLOCATE } from "@/components/ward-management/ward-patients";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestConfirm } from "@/components/wf";
import { fieldsMatchEveryWord } from "../search/search-text";
import { rankByNameStart } from "@/components/ward-management/ward-patient-name-rank";
import type { Instant } from "../ward-clock";
import { EMPTY_NEW_PATIENT, type useReferralRegistrationDraft } from "./use-referral-command-completion";
import { discardReferralDraft, referralDraftSessionVersion } from "./referral-draft-cache";
import { keptDraftPersonIdOf } from "./referral-draft-hooks";
import { useWardFlowSelect } from "../ward-flow-provider";
import { NO_PATIENT_KEY, patientKeyFor, sampleProfile, type MockPatientProfile } from "./ward-referral-drawer-model";

type RegistrationDraft = ReturnType<typeof useReferralRegistrationDraft>;
type PatientRecords = Parameters<typeof sampleProfile>[1];

/** Register matches listed under the search; the count of the rest is always said (R2-10-17). */
const REGISTER_MATCH_ROWS = 8;

/** Unregistered identity stays in memory; incomplete date text is work even without an ISO value. */
export function useReferralRegistrationWork({ newPatient, setNewPatient, invalidateRegistration }: RegistrationDraft) {
  const [newPatientDateText, setDateText] = useState<string | undefined>(undefined);
  const setNewPatientDateText = useCallback(
    (text: string) => {
      invalidateRegistration();
      setDateText(text);
    },
    [invalidateRegistration],
  );
  const resetNewPatient = () => {
    setNewPatient(EMPTY_NEW_PATIENT);
    setDateText(undefined);
  };
  const newPatientDirty = !!newPatientDateText || JSON.stringify(newPatient) !== JSON.stringify(EMPTY_NEW_PATIENT);
  return { newPatientDateText, setNewPatientDateText, newPatientDirty, resetNewPatient };
}

/** Patient search and its guarded selection share one record lookup and registration-intent fence. */
export function useReferralPatientSelection({
  activePatientKey,
  searchQuery,
  profiles,
  record,
  now,
  dirty,
  revision,
  ownerVersion,
  registrationDraft,
  setSearchQuery,
  setIsSearchOpen,
  onSelect: selectOnForm,
  stopDraftAutosave,
  draftDiscardOwner,
  onOpenKeptDraft,
  draftDesk = "",
}: {
  activePatientKey: string;
  searchQuery: string;
  profiles: Record<string, MockPatientProfile>;
  record: PatientRecords;
  now: Instant;
  dirty: boolean;
  revision: string;
  ownerVersion: number;
  registrationDraft: RegistrationDraft;
  setSearchQuery: (query: string) => void;
  setIsSearchOpen: (open: boolean) => void;
  onSelect: (key: string, addedInForm: boolean) => void;
  stopDraftAutosave: () => void;
  /** Null when the kept draft belongs to someone else, so this form never clears it. */
  draftDiscardOwner: number | null;
  /** Reopens the form on the draft kept earlier for this person. */
  onOpenKeptDraft: (personId: string) => void;
  /** MR-25: the desk that is writing; only its own kept draft is offered. */
  draftDesk?: string;
}) {
  const { scenario, worldGeneration } = useWardFlowSelect("scenario", "worldGeneration");
  const draftScope = `${scenario}/${worldGeneration}`;
  const context = JSON.stringify([activePatientKey, revision]);
  const contextRef = useRef<string | null>(context);
  useEffect(() => {
    contextRef.current = context;
    return () => {
      contextRef.current = null;
    };
  }, [context]);
  const { movements, patients, referrals, dayZero, admissions, units } = record;
  // Match like header search: every folded word, with commas separating names, never near spellings.
  const { filteredPatients, patientMatchTotal } = useMemo(() => {
    const query = searchQuery.replace(/,/g, " ").trim();
    const visible = Object.values(profiles).filter((patient) => patient.id !== NO_PATIENT_KEY);
    if (!query) return { filteredPatients: visible, patientMatchTotal: visible.length };
    const matches = visible.filter((patient) =>
      fieldsMatchEveryWord(query, [patient.name, patient.umrn, patient.dob, patient.origin]),
    );
    const shown = new Set(
      visible.map((patient) => (patient.umrn === UMRN_TO_ALLOCATE ? `${patient.name} ${patient.dob}` : patient.umrn)),
    );
    const records = { movements, patients, referrals, dayZero, admissions, units };
    const more = patients
      .filter(
        (patient) =>
          !shown.has(patient.umrn || `${patient.familyName}, ${patient.givenName} ${patient.dateOfBirth}`) &&
          fieldsMatchEveryWord(query, [`${patient.givenName} ${patient.familyName}`, patient.umrn]),
      )
      .map((patient) => ({ patient, name: `${patient.familyName}, ${patient.givenName}`, umrn: patient.umrn }));
    const extra = rankByNameStart(more, query, { exactFirst: true })
      .slice(0, REGISTER_MATCH_ROWS)
      .map(({ patient }) => sampleProfile(patientKeyFor(patient.id, records) ?? "custom", records, now));
    return {
      filteredPatients: rankByNameStart([...matches, ...extra], query, { exactFirst: true }),
      patientMatchTotal: matches.length + more.length,
    };
  }, [searchQuery, profiles, movements, patients, referrals, dayZero, admissions, units, now]);

  function onSelect(key: string, addedInForm: boolean) {
    setSearchQuery("");
    setIsSearchOpen(false);
    selectOnForm(key, addedInForm);
  }

  function handleSelectPatient(key: string, addedInForm = false) {
    // Retire an earlier registration before awaiting confirmation, so its late result cannot select.
    registrationDraft.invalidateRegistration();
    const selectionIntent = registrationDraft.getIntentVersion();
    if (key === activePatientKey) {
      setSearchQuery("");
      setIsSearchOpen(false);
      return;
    }
    const selected = () => {
      const patient = profiles[key] ?? sampleProfile(key, record, now);
      return `${patient.name}, ${patient.umrn}`;
    };
    const stillAsked = () =>
      contextRef.current === context &&
      registrationDraft.getIntentVersion() === selectionIntent &&
      ownerVersion === referralDraftSessionVersion();
    // R2-28-03: a draft already kept for this person is offered before a new form saves over it.
    // Escape and a failed dialog open the kept draft, so neither can lose it.
    const select = () => {
      const draftOwner = addedInForm ? undefined : keptDraftPersonIdOf(key, draftScope, record, draftDesk);
      if (draftOwner === undefined) {
        onSelect(key, addedInForm);
        return;
      }
      void requestConfirm({
        title: "Open the kept draft?",
        message: `A referral draft for ${selected()} is kept in this tab. Starting a new referral replaces it.`,
        confirmLabel: "Start a new referral",
        cancelLabel: "Open the kept draft",
      }).then((startNew) => {
        if (!stillAsked()) return;
        if (startNew) onSelect(key, addedInForm);
        else {
          stopDraftAutosave();
          // The change of patient was already confirmed, so the details typed here go.
          if (dirty) discardReferralDraft(draftDiscardOwner);
          onOpenKeptDraft(draftOwner);
        }
      });
    };
    if (!addedInForm && dirty) {
      void requestConfirm({
        title: "Change patient?",
        message: `Changing to ${selected()}, discards the current patient's referral details. Keep editing to retain them.`,
        confirmLabel: "Discard and change patient",
        cancelLabel: "Keep editing",
      }).then((confirmed) => {
        if (confirmed && stillAsked()) select();
      });
      return;
    }
    select();
  }
  return { filteredPatients, patientMatchTotal, handleSelectPatient };
}
