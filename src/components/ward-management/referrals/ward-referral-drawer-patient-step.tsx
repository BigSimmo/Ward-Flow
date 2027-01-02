"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { Search, User, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { AGE_NOT_KNOWN, COHORTS, type ReferralAgeBand } from "@/components/ward-management/ward-model";
import { GENDERS, type Gender } from "@/components/ward-management/ward-patients";
import { RECORDED_SEXES, genderLabel, type RecordedSex } from "@/components/ward-management/ward-model-vocabulary";
import {
  NOT_ON_SENDING_WARD_REASONS,
  type NotOnSendingWardReason,
} from "@/components/ward-management/ward-change-reasons";
import styles from "./ward-referral-drawer.module.css";
import { Checkbox, DateField, Segmented, StatusGlyph, type ChoiceItem, type ErrorSummaryItem } from "@/components/wf";
import { revealWardOption } from "@/components/ward-management/ward-scroll";
import { ReadmissionFlag } from "@/components/ward-management/ward-readmission-flag";
import { ageSexLabel, formatDob } from "./ward-referral-drawer-model";
import { Field, InlineError, SelectBox, StepErrors, CardHead } from "./ward-referral-drawer-fields";
import { ageBandCheck } from "./referral-age-band";
import { calendarDateOf } from "@/components/ward-management/ward-clock";
import { CarriedNote } from "./referral-carried-note";
import { carriedNotesFor } from "./referral-carry-over";
import { ReferralCatchmentCard } from "./ward-referral-drawer-catchment";
import type { WardReferralDrawerState } from "./use-ward-referral-drawer-state";
import { announceToWardShell } from "@/components/ward-management/shell/ward-live-region";
import { siteDirectory } from "@/components/ward-management/ward-sites";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { UMRN_TO_ALLOCATE } from "@/components/ward-management/ward-patients";
import { UmrnSymbolWarning } from "@/components/ward-management/umrn-symbol-warning";
import { ReferralDuplicateCheck } from "./ward-referral-drawer-duplicate-check";
import { ReferralFold } from "./ward-referral-drawer-referral-step";
import { useKeepTypedOnAdd } from "./referral-keep-typed";

/**
 * Names and suburbs have no hard cap (Josh, 5 Nov 2026), as on Add a patient: over 100 characters
 * shows a plain warning under the field and still saves.
 */
const LONG_TEXT_WARNING = 100;
const longTextWarning = (value: string, what: "name" | "suburb") =>
  value.trim().length > LONG_TEXT_WARNING ? `Long ${what}. Check it is right.` : undefined;

/** Step 1, Patient: find or add the person, the priority grid and the catchment card. */
/** RF3: kit segments instead of the browser's drop-downs. Nothing is chosen until someone picks. */
const NEW_PATIENT_SEX_ITEMS: ChoiceItem<RecordedSex | "">[] = RECORDED_SEXES.filter(
  (sex) => sex !== "Not recorded",
).map((sex) => ({ id: sex, label: sex }));
const NEW_PATIENT_GENDER_ITEMS: ChoiceItem<Gender | "">[] = GENDERS.map((gender) => ({
  id: gender,
  label: genderLabel(gender),
}));

export function ReferralPatientStep({
  s,
  alreadyOpen,
  alreadyOpenHref,
}: {
  s: WardReferralDrawerState;
  alreadyOpen: string | undefined;
  alreadyOpenHref: string | undefined;
}) {
  const {
    onClose,
    searchId,
    searchInputRef,
    addPatientGate,
    fromEntryPoint,
    activePatientKey,
    searchQuery,
    setSearchQuery,
    isSearchOpen,
    setIsSearchOpen,
    noPatientChosen,
    sectionId,
    ageBand,
    setAgeBand,
    ageBandNote,
    previewOpen,
    setGuardOpen,
    newPatientOpen,
    setNewPatientOpen,
    resetNewPatient,
    newPatient,
    newPatientDateText,
    setNewPatientDateText,
    setNewPatient,
    newPatientError,
    newPatientPending,
    setNewPatientError,
    confirmationOpen,
    isPhone,
    liveMovement,
    patientRecord,
    catchmentNotKnown,
    activeSection,
    unidentified,
    setUnidentified,
    destType,
    dirty,
    currentPatient,
    handleSelectPatient,
    filteredPatients,
    patientMatchTotal,
    addNewPatient,
    patientShowErrors,
    readmissionFlag,
    sendingWard,
    notOnSendingWard,
    notOnWardReason,
    setNotOnWardReason,
    heldBedWardName,
    openJourney,
    originSiteCode,
    deskOriginSite,
    setOriginSiteCode,
    setSourceKind,
  } = s;
  // Feature 39: a carried legal status and expiry show in the summary while the form still holds them.
  const carriedNotes = carriedNotesFor(s.carry, s);
  // Item 68: answers typed before this person was added inside the form stay on it, and say so.
  const keptTypedNames = useKeepTypedOnAdd(s);
  // WS-08 (H-0973): this person already has an open ED movement that starts somewhere else.
  const journeyElsewhere = openJourney && openJourney.siteCode !== originSiteCode ? openJourney : undefined;
  const originName = siteDirectory.find((site) => site.code === originSiteCode)?.emergencyDepartment?.name;
  const someoneChosen = !!patientRecord || unidentified !== null;
  // The band worked out from the date of birth shows as plain text with Change; a band that differs
  // from it, or one the person chose to change, keeps the select and its warning (D-179(2)).
  const [ageBandOpen, setAgeBandOpen] = useState(false);
  // 24d: the age the date of birth gives, beside the chosen band.
  const ageCheck =
    patientRecord && s.dayZero instanceof Date
      ? ageBandCheck(
          patientRecord.dateOfBirth,
          calendarDateOf(s.now, s.dayZero),
          ageBand === AGE_NOT_KNOWN ? "" : ageBand,
        )
      : null;
  const derivedBand = !!ageCheck && !ageCheck.mismatch && ageBand !== "" && !ageBandOpen;
  // H-0731: choosing a person to refer opens their record, which shows its recorded address. In the
  // signed-in shared workspace the server logs that opening and only then sends the address. Logged
  // as the patient record: a first referral has no referral or journey for the server to match yet.
  // A missing address is "not recorded" only once the server has sent this record's detail.
  const session = useContext(SharedSessionContext);
  const chosenId = patientRecord?.id;
  const [addressReply, setAddressReply] = useState<{ id: string; sent: boolean }>();
  useEffect(() => {
    if (!chosenId || !session) return;
    let current = true;
    void Promise.resolve(session.logRecordView(chosenId, "patient"))
      .then((sent) => sent === true)
      .catch(() => false)
      .then((sent) => {
        if (current) setAddressReply({ id: chosenId, sent });
      });
    return () => {
      current = false;
    };
  }, [session, chosenId]);
  const addressReplied = addressReply?.id === chosenId ? addressReply : undefined;
  const addressUnknown = !!session && !!chosenId && !addressReplied?.sent;
  // Audit A-4: the search keeps the typeahead's keys (search/patient-typeahead.tsx). Nothing is
  // highlighted until an Arrow key moves there, and a new list starts with nothing highlighted.
  const [highlight, setHighlight] = useState(-1);
  const resultsKey = filteredPatients.map((p) => p.id).join("|");
  const [seenResultsKey, setSeenResultsKey] = useState(resultsKey);
  if (resultsKey !== seenResultsKey) {
    setSeenResultsKey(resultsKey);
    setHighlight(-1);
  }
  // Change patient opens the full list before anything is typed; "No patient matches" needs a search.
  const searching = isSearchOpen && searchQuery.trim().length > 0;
  const showResults = isSearchOpen && filteredPatients.length > 0;
  // R2-10-17: a cut list says so, so a person further down is never read as not on the register.
  const cutLine =
    patientMatchTotal > filteredPatients.length
      ? `Showing ${filteredPatients.length} of ${patientMatchTotal}. Type more to narrow the list.`
      : null;
  // D-95 (3 Nov 2026): a press outside the search closes its results, as Escape does.
  const searchWrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isSearchOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const wrap = searchWrapRef.current;
      if (wrap && event.target instanceof Node && !wrap.contains(event.target)) {
        setIsSearchOpen(false);
        setHighlight(-1);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [isSearchOpen, setIsSearchOpen]);
  const resultsId = `${searchId}-results`;
  useEffect(() => {
    if (showResults && highlight >= 0) revealWardOption(document.getElementById(`${searchId}-opt-${highlight}`));
  }, [highlight, showResults, searchId]);
  // The step's faults in field order, worded as the fields word them, for the error summary.
  const problems: ErrorSummaryItem[] = patientShowErrors
    ? [
        ...(!someoneChosen
          ? [{ id: searchId, text: "Find a patient, add a new patient, or choose Not yet identified" }]
          : []),
        ...(!patientRecord && unidentified !== null && !unidentified.trim()
          ? [{ id: `${sectionId}-unidentified`, text: "Describe the person" }]
          : []),
        ...(sendingWard && notOnSendingWard && someoneChosen && !heldBedWardName && !notOnWardReason
          ? [{ id: `${sectionId}-not-on-ward`, text: "Choose why the ward is referring them" }]
          : []),
        ...(!liveMovement && someoneChosen && !ageBand
          ? [{ id: `${sectionId}-age-band`, text: "Choose the age band" }]
          : []),
        // FORM-REF (Josh, 5 Nov 2026): the catchment and home region warn in Before you send, and
        // never stop the next step. A community team referral still needs its team.
        ...(catchmentNotKnown && s.destType === "community"
          ? [{ id: `${sectionId}-team`, text: "Choose the community team, or send to a ward or ED" }]
          : []),
      ]
    : [];
  return (
    <div
      id={`${sectionId}-patient`}
      className={styles.sectionPanel}
      hidden={previewOpen || confirmationOpen || activeSection !== "patient"}
    >
      <StepErrors items={problems} action="before the next step" />
      <section className={styles.refCard}>
        <CardHead icon={newPatientOpen ? UserPlus : User} title={newPatientOpen ? "Add patient" : "Patient"}>
          {/* RF3 (Current Issues, 3 Nov 2026): while a new patient is being added, the card is only that
              form, with its own close; the search and the chosen person come back when it closes. */}
          <button
            type="button"
            hidden={newPatientOpen || s.patientAddedInForm}
            className={`${styles.btn} ${styles.btnGhost}`}
            aria-expanded={newPatientOpen}
            aria-controls={newPatientOpen ? `${sectionId}-new-patient` : undefined}
            data-testid="ward-referral-new-patient-toggle"
            onClick={() => {
              setNewPatientOpen((open) => !open);
              setNewPatientError(null);
              // This button hides itself, so focus goes on to the form it opened.
              window.requestAnimationFrame(() => document.getElementById(`${sectionId}-np-family`)?.focus());
            }}
          >
            <UserPlus aria-hidden="true" />
            Add patient
          </button>
        </CardHead>
        <div className={styles.cardBody} data-adding={newPatientOpen || undefined}>
          {newPatientOpen ? (
            <form
              id={`${sectionId}-new-patient`}
              className={styles.newPatient}
              onSubmit={addNewPatient}
              noValidate
              data-testid="ward-referral-new-patient"
            >
              <div className={styles.newPatientHead}>
                <p className={styles.bodyMeta}>
                  Not found in search? Add them here and they are used for this referral.
                </p>
                <button
                  type="button"
                  className={styles.newPatientClose}
                  aria-label="Close new patient"
                  onClick={() => {
                    // Closing gives up the new patient too, like Back to search, so no guard asks later.
                    resetNewPatient();
                    setNewPatientOpen(false);
                    window.requestAnimationFrame(() =>
                      document.querySelector<HTMLElement>('[data-testid="ward-referral-new-patient-toggle"]')?.focus(),
                    );
                  }}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              {/* Thread C mock-up: the four required fields sit two by two, and the optional ones fold. */}
              <div className={styles.fieldGrid}>
                <Field
                  label="Family name"
                  htmlFor={`${sectionId}-np-family`}
                  required
                  warning={longTextWarning(newPatient.familyName, "name")}
                >
                  <input
                    id={`${sectionId}-np-family`}
                    className={styles.fieldInput}
                    value={newPatient.familyName}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="done"
                    onChange={({ target: { value } }) => setNewPatient((p) => ({ ...p, familyName: value }))}
                  />
                </Field>
                <Field
                  label="Given name"
                  htmlFor={`${sectionId}-np-given`}
                  required
                  warning={longTextWarning(newPatient.givenName, "name")}
                >
                  <input
                    id={`${sectionId}-np-given`}
                    className={styles.fieldInput}
                    value={newPatient.givenName}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    enterKeyHint="done"
                    onChange={({ target: { value } }) => setNewPatient((p) => ({ ...p, givenName: value }))}
                  />
                </Field>
                <Field label="Date of birth" htmlFor={`${sectionId}-np-dob`} required>
                  {/* Typed as DD/MM/YYYY in the kit's date box, never the browser's picker (bug list row 25).
                      The draft still holds YYYY-MM-DD, as Add a patient's does. */}
                  <DateField
                    id={`${sectionId}-np-dob`}
                    twoDigitYear="past"
                    value={newPatient.dateOfBirth}
                    rawText={newPatientDateText}
                    onRawTextChange={setNewPatientDateText}
                    onValueChange={(dateOfBirth) => setNewPatient((p) => ({ ...p, dateOfBirth }))}
                  />
                </Field>
                <div>
                  <Field label="UMRN" htmlFor={`${sectionId}-np-umrn`} required={!newPatient.umrnLater}>
                    <input
                      id={`${sectionId}-np-umrn`}
                      className={styles.fieldInput}
                      value={newPatient.umrn}
                      disabled={newPatient.umrnLater}
                      placeholder={newPatient.umrnLater ? UMRN_TO_ALLOCATE : undefined}
                      maxLength={20}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="done"
                      // One word in capitals, as Add a patient writes it (31 Oct 2026).
                      onChange={({ target: { value } }) =>
                        setNewPatient((p) => ({ ...p, umrn: value.replace(/\s+/g, "").toUpperCase() }))
                      }
                    />
                    <UmrnSymbolWarning umrn={newPatient.umrn} />
                  </Field>
                  {/* D-653: the same tick as Add a patient, so nobody types a made-up number. */}
                  <Checkbox
                    data-testid="ward-referral-umrn-later"
                    checked={newPatient.umrnLater ?? false}
                    disabled={newPatientPending}
                    onChange={({ target: { checked } }) =>
                      setNewPatient((p) => ({ ...p, umrnLater: checked, umrn: checked ? "" : p.umrn }))
                    }
                    label="Not allocated yet, add it later"
                  />
                </div>
              </div>
              <ReferralFold
                inset
                title="More about this person"
                holds="Recorded sex, gender and suburb"
                added={(newPatient.sex ? 1 : 0) + (newPatient.gender ? 1 : 0) + (newPatient.suburb.trim() ? 1 : 0)}
                testId="ward-referral-fold-new-patient"
              >
                <div className={styles.fieldGrid} data-layout="three">
                  {/* WT-05 (walk-through, 26 Oct 2026): recorded sex is asked once, here, and the referral
                      and placement start from it instead of "Not recorded". */}
                  <div className={styles.npChoices}>
                    <div className={styles.npChoice}>
                      <span className={styles.npChoiceLabel} id={`${sectionId}-np-sex`}>
                        Recorded sex
                      </span>
                      <Segmented
                        label="Recorded sex"
                        items={NEW_PATIENT_SEX_ITEMS}
                        value={newPatient.sex ?? ""}
                        onChange={(sex) => setNewPatient((p) => ({ ...p, sex: sex as RecordedSex | "" }))}
                      />
                    </div>
                    <div className={styles.npChoice}>
                      <span className={styles.npChoiceLabel} id={`${sectionId}-np-gender`}>
                        Gender <small>used for bed matching</small>
                      </span>
                      <Segmented
                        label="Gender"
                        items={NEW_PATIENT_GENDER_ITEMS}
                        value={newPatient.gender}
                        onChange={(gender) => setNewPatient((p) => ({ ...p, gender: gender as Gender | "" }))}
                      />
                    </div>
                  </div>
                  <Field
                    label="Suburb"
                    htmlFor={`${sectionId}-np-suburb`}
                    warning={longTextWarning(newPatient.suburb, "suburb")}
                  >
                    <input
                      id={`${sectionId}-np-suburb`}
                      className={styles.fieldInput}
                      list={`${sectionId}-suburbs`}
                      value={newPatient.suburb}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="words"
                      onChange={({ target: { value } }) => setNewPatient((p) => ({ ...p, suburb: value }))}
                    />
                  </Field>
                </div>
              </ReferralFold>
              <ReferralDuplicateCheck
                draft={newPatient}
                onUse={(key) => {
                  // As a record added in this form: the referral details stay, so no discard question.
                  handleSelectPatient(key, true);
                  // Selecting the person already chosen returns early, so close the form here too.
                  setNewPatientOpen(false);
                }}
              />
              {newPatientError ? (
                <p className={styles.fieldError} role="alert">
                  <StatusGlyph tone="danger" size={9} />
                  {newPatientError}
                </p>
              ) : null}
              <div className={styles.confirmRow}>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnTint}`}
                  {...addPatientGate.buttonProps}
                  disabled={newPatientPending || addPatientGate.buttonProps.disabled}
                  aria-busy={newPatientPending || undefined}
                >
                  <UserPlus aria-hidden="true" />
                  {newPatientPending ? "Adding patient…" : "Add and use for this referral"}
                </button>
                {addPatientGate.note}
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => {
                    // Back to search discards what was typed, so no guard later asks about details already given up.
                    resetNewPatient();
                    setNewPatientOpen(false);
                  }}
                >
                  Back to search
                </button>
              </div>
            </form>
          ) : null}
          {fromEntryPoint && patientRecord && !isSearchOpen && !searchQuery ? null : (
            <div ref={searchWrapRef} className={styles.patientSearchWrap}>
              <Search className={styles.patientSearchIcon} aria-hidden="true" />
              <input
                autoComplete="off"
                ref={searchInputRef}
                type="search"
                role="combobox"
                id={searchId}
                className={styles.patientSearchInput}
                aria-label="Find a patient"
                aria-invalid={patientShowErrors && !patientRecord && unidentified === null ? true : undefined}
                aria-haspopup="listbox"
                aria-expanded={showResults}
                aria-autocomplete="list"
                aria-controls={showResults ? resultsId : undefined}
                aria-activedescendant={showResults && highlight >= 0 ? `${searchId}-opt-${highlight}` : undefined}
                placeholder="Name or UMRN"
                autoCorrect="off"
                autoCapitalize="none"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                onFocus={() => {
                  if (searchQuery.trim().length > 0) setIsSearchOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    // Closes the list only; the drawer's own Escape stays for the next press.
                    if (!showResults) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setIsSearchOpen(false);
                    setHighlight(-1);
                    return;
                  }
                  if (!showResults) {
                    if (event.key === "ArrowDown" && searchQuery.trim().length > 0) {
                      event.preventDefault();
                      setIsSearchOpen(true);
                    }
                    return;
                  }
                  const last = filteredPatients.length - 1;
                  if (event.key === "ArrowDown") setHighlight((i) => (i >= last ? 0 : i + 1));
                  else if (event.key === "ArrowUp") setHighlight((i) => (i <= 0 ? last : i - 1));
                  else if (event.key === "Home") setHighlight(0);
                  else if (event.key === "End") setHighlight(last);
                  else if (event.key === "Enter" && highlight >= 0) {
                    setHighlight(-1);
                    handleSelectPatient(filteredPatients[highlight]!.id);
                  } else return;
                  event.preventDefault();
                }}
                spellCheck="false"
                data-gramm="false"
                data-enable-grammarly="false"
              />
              {searchQuery ? (
                <button
                  type="button"
                  className={styles.patientSearchClear}
                  onClick={() => {
                    setSearchQuery("");
                    setIsSearchOpen(false);
                  }}
                  aria-label="Clear search input"
                >
                  <X aria-hidden="true" />
                </button>
              ) : null}
              {isPhone ? null : <kbd className={styles.kbd}>/</kbd>}

              <p className="sr-only" role="status" aria-live="polite">
                {showResults || searching
                  ? filteredPatients.length > 0
                    ? `${patientMatchTotal} ${patientMatchTotal === 1 ? "synthetic patient matches" : "synthetic patients match"}.${cutLine ? ` ${cutLine}` : ""}`
                    : "No patient matches."
                  : ""}
              </p>
              {searching && filteredPatients.length === 0 ? (
                <p className={styles.patientSearchResults} data-testid="referral-patient-no-match">
                  No patient matches. Check the name or UMRN, or add a new patient.
                </p>
              ) : null}
              {showResults ? (
                <div
                  id={resultsId}
                  className={styles.patientSearchResults}
                  role="listbox"
                  aria-label="Matching patients"
                >
                  {filteredPatients.map((p, index) => (
                    <button
                      key={p.id}
                      id={`${searchId}-opt-${index}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={highlight === index}
                      className={styles.patientSearchResultItem}
                      data-active={highlight === index || activePatientKey === p.id}
                      onClick={() => handleSelectPatient(p.id)}
                    >
                      <span className={styles.resultAvatar} aria-hidden="true">
                        {p.initials}
                      </span>
                      <span className={styles.resultText}>
                        <span className={styles.searchResultName}>
                          {p.name} ({ageSexLabel(p)})
                        </span>
                        <span className={styles.searchResultMeta}>
                          <span className={styles.mono}>{p.umrn}</span> · {p.origin.split("·")[0].trim()}
                        </span>
                      </span>
                      <span className={styles.searchResultBadge}>{p.legalStatus.split("·")[0].trim()}</span>
                      {activePatientKey === p.id ? <StatusGlyph tone="success" size={10} /> : null}
                    </button>
                  ))}
                  {cutLine ? (
                    <p aria-hidden="true" className={styles.searchResultMeta} data-testid="referral-patient-cut">
                      {cutLine}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
          {patientShowErrors && !someoneChosen ? (
            <InlineError>Find a patient, add a new patient, or choose Not yet identified</InlineError>
          ) : null}

          {patientRecord ? (
            <div className={styles.patientIdentity}>
              <span className={styles.patientAvatar} aria-hidden="true">
                {currentPatient.initials}
              </span>
              <div className={styles.patientIdentityText}>
                <p className={styles.patientName}>
                  {currentPatient.name} ({ageSexLabel(currentPatient)})
                </p>
                <p className={`${styles.patientSub} ${styles.patientSubWrap}`}>
                  {isPhone || currentPatient.umrn === UMRN_TO_ALLOCATE ? null : "UMRN "}
                  <span className={styles.mono}>{currentPatient.umrn}</span> · DOB {formatDob(currentPatient.dob)}
                  {/* RF4: "Medicare Not recorded" was a third fact that told the referrer nothing. */}
                  {currentPatient.medicare && currentPatient.medicare !== "Not recorded"
                    ? ` · Medicare ${currentPatient.medicare}`
                    : null}
                </p>
                <ReadmissionFlag flag={readmissionFlag} testId="ward-referral-readmission" />
              </div>
              <button
                type="button"
                className={styles.btn}
                aria-label="Change patient"
                onClick={() => {
                  setSearchQuery("");
                  setIsSearchOpen(true);
                  requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
              >
                Change
              </button>
            </div>
          ) : unidentified === null ? (
            <div className={styles.confirmRow}>
              {noPatientChosen ? (
                // The search, Add patient and Not yet identified already say how, so the
                // line says only what is true.
                <p className={`${styles.patientSub} ${styles.patientSubWrap}`} data-testid="ward-referral-no-patient">
                  No patient chosen
                </p>
              ) : null}
              <button
                type="button"
                className={styles.btn}
                data-testid="ward-referral-unidentified"
                onClick={() => setUnidentified("")}
              >
                Not yet identified
              </button>
            </div>
          ) : (
            <div className={styles.fieldGrid}>
              <Field
                label="Describe the person"
                htmlFor={`${sectionId}-unidentified`}
                required
                hint="name if known, or a description"
                error={patientShowErrors && !unidentified.trim() ? "Describe the person" : null}
                wide
              >
                <input
                  id={`${sectionId}-unidentified`}
                  className={styles.fieldInput}
                  data-testid="ward-referral-unidentified-description"
                  value={unidentified}
                  maxLength={120}
                  autoComplete="off"
                  placeholder='For example, "J. Smith (unconfirmed)" or man about 30, brought in by police'
                  onChange={(e) => setUnidentified(e.target.value)}
                />
              </Field>
              <div className={styles.confirmRow}>
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => {
                    setUnidentified(null);
                    setIsSearchOpen(true);
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }}
                >
                  Find a patient instead
                </button>
              </div>
            </div>
          )}

          {alreadyOpen ? (
            <div className={styles.suggestion} data-testid="ward-referral-already-open">
              <StatusGlyph tone="warning" size={9} />
              <span className={styles.suggestionText}>
                <strong>{alreadyOpen}</strong>
                <small>Check where this case is before sending another</small>
              </span>
              <Link
                className={styles.btn}
                href={alreadyOpenHref ?? "/bedchart/referrals"}
                data-own-leave-guard="true"
                onClick={(event) => {
                  if (dirty) {
                    event.preventDefault();
                    setGuardOpen(true);
                    return;
                  }
                  onClose();
                }}
              >
                Where this case is
              </Link>
            </div>
          ) : null}
          {journeyElsewhere ? (
            <div className={styles.suggestion} data-testid="ward-referral-open-journey">
              <StatusGlyph tone="warning" size={9} />
              <span className={styles.suggestionText}>
                <strong>Already on an open ED movement at {journeyElsewhere.edName}</strong>
                <small>
                  {originName
                    ? `Sending from ${originName} starts a second movement.`
                    : "Sending starts a second movement."}
                </small>
              </span>
              {/* An ED desk refers from its own department only, so it is told and offered no switch. */}
              {deskOriginSite ? null : (
                <button
                  type="button"
                  className={styles.btn}
                  onClick={() => {
                    setSourceKind("ed");
                    setOriginSiteCode(journeyElsewhere.siteCode);
                    announceToWardShell(`Referring from ${journeyElsewhere.edName}.`);
                  }}
                >
                  Refer from {journeyElsewhere.edName}
                </button>
              )}
            </div>
          ) : null}
          {sendingWard && notOnSendingWard && (patientRecord || unidentified !== null) ? (
            <div data-testid="ward-referral-not-on-sending-ward">
              <div className={styles.suggestion}>
                <StatusGlyph tone={heldBedWardName ? "danger" : "warning"} size={9} />
                <span className={styles.suggestionText}>
                  <strong>Not in a bed on {sendingWard.name}</strong>
                  <small>
                    {heldBedWardName
                      ? `They already have a bed, or a pulled bed, on ${heldBedWardName}, so this ward cannot send them as a new admission.`
                      : destType === "ward"
                        ? "This goes as a new admission, not a transfer."
                        : "A ward usually refers its own inpatients."}
                  </small>
                </span>
              </div>
              {heldBedWardName ? null : (
                <div className={styles.fieldGrid}>
                  <Field
                    label="Why is the ward referring them?"
                    htmlFor={`${sectionId}-not-on-ward`}
                    required
                    error={patientShowErrors && !notOnWardReason ? "Choose why the ward is referring them" : null}
                  >
                    <SelectBox>
                      <select
                        autoComplete="off"
                        id={`${sectionId}-not-on-ward`}
                        className={styles.fieldSelect}
                        value={notOnWardReason}
                        onChange={(e) => setNotOnWardReason(e.target.value as NotOnSendingWardReason | "")}
                      >
                        <option value="">Choose a reason</option>
                        {NOT_ON_SENDING_WARD_REASONS.map((reason) => (
                          <option key={reason}>{reason}</option>
                        ))}
                      </select>
                    </SelectBox>
                  </Field>
                </div>
              )}
            </div>
          ) : null}
          {!liveMovement && (patientRecord || unidentified !== null) ? (
            <div className={styles.fieldGrid}>
              {derivedBand ? (
                <div className={styles.formField} data-testid="ward-referral-age-band-derived">
                  <span className={styles.required} id={`${sectionId}-age-band-label`}>
                    Age band
                  </span>
                  <p className={styles.fieldHint} id={`${sectionId}-age-band`} tabIndex={-1}>
                    {ageBand}, age {ageCheck?.age} from the date of birth.{" "}
                    <button
                      type="button"
                      className={styles.textLink}
                      data-testid="ward-referral-age-band-change"
                      aria-label="Change age band"
                      onClick={() => setAgeBandOpen(true)}
                    >
                      Change
                    </button>
                  </p>
                  {ageBand === "Adult" && ageBandNote ? (
                    <p className={styles.fieldHint} data-testid="ward-referral-age-band-note">
                      {ageBandNote}
                    </p>
                  ) : null}
                </div>
              ) : (
                <Field
                  label="Age band"
                  htmlFor={`${sectionId}-age-band`}
                  required
                  error={patientShowErrors && !ageBand ? "Choose the age band" : null}
                >
                  <SelectBox>
                    <select
                      autoComplete="off"
                      id={`${sectionId}-age-band`}
                      className={styles.fieldSelect}
                      value={ageBand}
                      onChange={(e) => setAgeBand(e.target.value as ReferralAgeBand | "")}
                    >
                      <option value="">Choose age band</option>
                      {COHORTS.map((cohort) => (
                        <option key={cohort}>{cohort}</option>
                      ))}
                      {/* Q28b (clinical sitting 26 Dec 2026): only for a person not yet identified. */}
                      {!patientRecord && unidentified !== null ? <option>{AGE_NOT_KNOWN}</option> : null}
                    </select>
                  </SelectBox>
                  {ageBand === AGE_NOT_KNOWN ? (
                    <p className={styles.fieldHint}>Nobody has to guess. Add the age when it is known.</p>
                  ) : null}
                  <CarriedNote note={carriedNotes.ageBand} field="age-band" />
                  {ageCheck ? (
                    <p
                      className={styles.fieldHint}
                      role={ageCheck.mismatch ? "status" : undefined}
                      data-testid="ward-referral-age-band-check"
                    >
                      {ageCheck.mismatch
                        ? `Age ${ageCheck.age} from the date of birth is the ${ageCheck.recordBand} band. Check the band.`
                        : `Age ${ageCheck.age} from the date of birth.`}
                    </p>
                  ) : null}
                  {ageBand === "Adult" && ageBandNote ? (
                    <p className={styles.fieldHint} data-testid="ward-referral-age-band-note">
                      {ageBandNote}
                    </p>
                  ) : null}
                </Field>
              )}
              <CarriedNote
                note={keptTypedNames.length > 0 ? `Kept from what you typed: ${keptTypedNames.join(", ")}` : null}
                field="kept-typed"
              />
            </div>
          ) : null}
        </div>
      </section>

      <ReferralCatchmentCard
        s={s}
        addressLine={
          patientRecord?.address
            ? `Recorded address ${patientRecord.address}`
            : !addressUnknown
              ? "No recorded address"
              : addressReplied
                ? "Address not available"
                : "Checking the recorded address"
        }
      />
    </div>
  );
}
