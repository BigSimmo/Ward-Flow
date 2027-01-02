"use client";

import { genderLabel, securityWord } from "@/components/ward-management/ward-model-vocabulary";
import { useState, type ReactNode } from "react";
import {
  Activity,
  Ambulance,
  BedSingle,
  ChevronDown,
  HeartHandshake,
  MapPin,
  Shield,
  Target,
  type LucideIcon,
} from "lucide-react";
import {
  ATS_CATEGORIES,
  URGENCY_LEVELS,
  RECORDED_SEXES,
  REFERRAL_GENDERS,
  genderReviewNeeded,
  type RecordedSex,
} from "@/components/ward-management/ward-model";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { siteDirectory } from "@/components/ward-management/ward-sites";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import styles from "./ward-referral-drawer.module.css";
import { TENTATIVE_DIAGNOSIS_BLOCKS } from "../ward-diagnosis";
import {
  Button,
  StatusGlyph,
  TIME_FIELD_ERROR,
  TimeField,
  parseTypedTime,
  type ErrorSummaryItem,
} from "@/components/wf";
import { ED_ARRIVAL_MODES, FIRST_CONTACT_TARGETS } from "./referral-submission";
import {
  GENDER_UNANSWERED,
  isListedOrigin,
  LEGAL_STATUS_FORM_CODES,
  legalStatusOptionLabel,
  REFERRAL_GENDER_NOT_RECORDED,
  referralGenderOf,
  RISK_FLAG_LABELS,
  type ReferralGenderAnswer,
  YES_NO,
  yesNo,
} from "./ward-referral-drawer-model";
import {
  NO_KNOWN_RISKS_KEY,
  NO_KNOWN_RISKS_LABEL,
  RISK_ANSWER_NEEDED,
  riskAnswered,
  riskFlagsOffered,
} from "@/components/ward-management/referral-risk-flags";
import { FromTriageCard } from "@/components/ward-management/ward-from-triage-card";
import { Field, InlineError, SelectBox, StepErrors, Choice, CardHead } from "./ward-referral-drawer-fields";
import { CarriedNote } from "./referral-carried-note";
import { ReferralAlternativesGroup } from "./referral-alternatives-group";
import { carriedNotesFor } from "./referral-carry-over";
import { NO_SENDING_WARD, type WardReferralDrawerState } from "./use-ward-referral-drawer-state";
import { COMMUNITY_REFERRAL_PURPOSES } from "@/components/ward-management/ward-model-referral-parts";
import { communityReferralPurposeLabel } from "@/components/ward-management/ward-referrals";
import { DocumentationPanel, documentationProblems } from "./referral-flow-panels";
import { LEGAL_STATUS_NOT_YET_RECORDED, LEGAL_STATUS_UNANSWERED } from "./referral-send-warnings";

const COMMUNITY_PURPOSE_LABELS = {
  follow_up: communityReferralPurposeLabel("follow_up"),
  assess_for_admission: communityReferralPurposeLabel("assess_for_admission"),
};

/**
 * One fold in a referral step card (Thread C mock-up, 26 Nov 2026): the Add patient fold's markup.
 * A title at the card-head weight, one 12px line naming what it holds, an "N added" count once
 * something is in it, and a chevron. Required fields never fold. A fold opens itself when a field
 * inside gets a value from elsewhere (a carried draft) or an error.
 */
export function ReferralFold({
  title,
  holds,
  added,
  invalid = false,
  icon: Icon,
  inset = false,
  testId,
  children,
}: {
  title: string;
  holds: string;
  added: number;
  invalid?: boolean;
  /** Given only when the fold is the whole card: the head then reads as the card head. */
  icon?: LucideIcon;
  /** Inside a card body rather than at its foot: drawn as a hairline box. */
  inset?: boolean;
  testId: string;
  children: ReactNode;
}) {
  const filled = added > 0;
  const [open, setOpen] = useState(filled || invalid);
  const [seen, setSeen] = useState({ filled, invalid });
  if (seen.filled !== filled || seen.invalid !== invalid) {
    // Opens on a rising edge only, so a reader who closes a filled fold keeps it closed.
    if ((filled && !seen.filled) || (invalid && !seen.invalid)) setOpen(true);
    setSeen({ filled, invalid });
  }
  return (
    <details
      className={styles.refFold}
      data-inset={inset || undefined}
      data-card={Icon ? true : undefined}
      data-testid={testId}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={styles.refFoldHead}>
        {Icon ? (
          <span className={styles.cardIcon} aria-hidden="true">
            <Icon aria-hidden="true" />
          </span>
        ) : null}
        <span className={styles.refFoldLines}>
          <span className={styles.refFoldTitle}>{title}</span>
          <span className={styles.refFoldSummary} data-testid={`${testId}-summary`}>
            {holds}
          </span>
        </span>
        {filled ? (
          <span className={styles.refFoldCount} data-testid={`${testId}-count`}>
            {added} added
          </span>
        ) : null}
        <ChevronDown aria-hidden="true" className={styles.refFoldChevron} />
      </summary>
      <div className={styles.refFoldBody}>{children}</div>
    </details>
  );
}

/** D-77 short form: what a community referral is for, then when the team should first make contact. */
function CommunityPurposeAndFollowUp({ s }: { s: WardReferralDrawerState }) {
  const { sectionId, communityPurpose, setCommunityPurpose, communityNeeds, setCommunityNeeds, setFlowError } = s;
  const carriedNotes = carriedNotesFor(s.carry, s);
  return (
    <>
      <section className={styles.refCard} data-testid="ward-referral-community-purpose">
        <CardHead icon={Target} title="Purpose">
          <span className={styles.asideText}>Required</span>
        </CardHead>
        <div className={styles.cardBody}>
          <Choice
            legend="What is this referral for?"
            name={`${sectionId}-community-purpose`}
            id={`${sectionId}-community-purpose`}
            options={COMMUNITY_REFERRAL_PURPOSES}
            labels={COMMUNITY_PURPOSE_LABELS}
            value={communityPurpose || undefined}
            required
            error={s.attempted.referral && !communityPurpose ? "Choose what the community referral is for" : null}
            onChange={(purpose) => {
              setCommunityPurpose(purpose);
              setFlowError(null);
            }}
          />
          <p className={styles.bodyMeta}>No bed is asked for either way.</p>
        </div>
      </section>
      <section className={styles.refCard} data-testid="ward-referral-needs">
        <CardHead icon={HeartHandshake} title="Follow-up">
          <span className={styles.asideText}>First contact required</span>
        </CardHead>
        <div className={styles.cardBody}>
          <div className={styles.fieldGrid}>
            <Choice
              legend="First contact within"
              name={`${sectionId}-first-contact`}
              id={`${sectionId}-first-contact`}
              options={FIRST_CONTACT_TARGETS}
              value={communityNeeds.firstContact}
              required
              error={
                s.attempted.referral && !communityNeeds.firstContact
                  ? "Choose when the team should first make contact"
                  : null
              }
              onChange={(firstContact) => {
                setCommunityNeeds((n) => ({ ...n, firstContact }));
                setFlowError(null);
              }}
            />
            <Choice
              legend="Home visit"
              name={`${sectionId}-home-visit`}
              options={YES_NO}
              value={yesNo(communityNeeds.homeVisit)}
              onChange={(v) => setCommunityNeeds((n) => ({ ...n, homeVisit: v === "Yes" }))}
            />
            {/* The carried note stays in the same grid cell as its field. */}
            <div>
              <Choice
                legend="Interpreter"
                name={`${sectionId}-interpreter`}
                options={YES_NO}
                value={yesNo(communityNeeds.interpreter)}
                onChange={(v) => setCommunityNeeds((n) => ({ ...n, interpreter: v === "Yes" }))}
              />
              <CarriedNote note={carriedNotes.interpreter} field="interpreter" />
            </div>
            <div>
              <Choice
                legend="Contact the carer"
                name={`${sectionId}-carer`}
                options={YES_NO}
                value={yesNo(communityNeeds.carerContact)}
                onChange={(v) => setCommunityNeeds((n) => ({ ...n, carerContact: v === "Yes" }))}
              />
              <CarriedNote note={carriedNotes.carerContact} field="carer" />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** Step 2, Referral: where it comes from, legal status and urgency, the presentation and the destination's needs. */
export function ReferralDetailsStep({ s }: { s: WardReferralDrawerState }) {
  const zone = useClockZoneLabel();
  const {
    sectionId,
    setSelectedUnitIds,
    previewOpen,
    confirmationOpen,
    attempted,
    activeSection,
    sourceKind,
    setSourceKind,
    deskOriginSite,
    originSiteCode,
    setOriginSiteCode,
    sendingTeam,
    setSendingTeam,
    referralSex,
    setReferralSex,
    referralGender,
    setReferralGender,
    identityFromRecord,
    sexFromRecord,
    genderFromRecord,
    highAcuity,
    setHighAcuity,
    destType,
    legalStatus,
    setLegalStatus,
    urgency,
    setUrgency,
    atsCategory,
    setAtsCategory,
    security,
    setSecurity,
    provisionalDiag,
    setProvisionalDiag,
    doctorNote,
    setDoctorNote,
    clinicalSummary,
    setClinicalSummary,
    riskFlags,
    edNeeds,
    setEdNeeds,
    edArrivalWrong,
    setEdArrivalWrong,
    toggleRisk,
    originValid,
    sendingWard,
    recordedWardLegal,
    senderMissing,
    reasonRoom,
    reasonNoteRequired,
    activePatientKey,
    documentation,
    setDocumentation,
    communityPurpose,
    communityNeeds,
    storyError,
  } = s;
  const carriedNotes = carriedNotesFor(s.carry, s);
  // Audit two #104: asked once. A record that holds both is stated here, with Change to reopen the questions.
  const [identityOpen, setIdentityOpen] = useState(false);
  const showIdentityQuestions = !identityFromRecord || identityOpen;
  // Q2 follow-on (D-330): a record holding one of the two states it and asks only the other.
  const askSex = showIdentityQuestions && (!sexFromRecord || identityOpen);
  const askGender = showIdentityQuestions && (!genderFromRecord || identityOpen);
  const onRecordLine = showIdentityQuestions && !identityOpen && (sexFromRecord || genderFromRecord);
  const community = destType === "community";
  // The location and referring service block only when the sending desk could not fill them
  // (`referralError`), so they are asked, marked and named here only then.
  const fromAsked = !sendingWard && !senderMissing;
  const originError =
    sourceKind === "ed" ? "Choose the referring emergency department" : "Choose the location of referral";
  const sourceMissing = fromAsked && sourceKind === "";
  const originMissing = fromAsked && !sourceMissing && !originValid;
  const sendingTeamMissing = fromAsked && sourceKind === "community" && !sendingTeam.trim();
  const genderUnanswered = destType === "ward" && referralGender === "";
  const securityUnanswered = destType === "ward" && security !== "Secure" && security !== "Open";
  const riskUnanswered = !riskAnswered(riskFlags);
  // The step's faults in the order the step shows them, for the error summary.
  const problems: ErrorSummaryItem[] = attempted.referral
    ? [
        ...(community && !communityPurpose
          ? [{ id: `${sectionId}-community-purpose`, text: "Choose what the community referral is for" }]
          : []),
        ...(community && !communityNeeds.firstContact
          ? [{ id: `${sectionId}-first-contact`, text: "Choose when the team should first make contact" }]
          : []),
        // FORM-REF (Josh, 5 Nov 2026): the reason warns in Before you send, so only what blocks is
        // listed here. The location and referring service block when the sending desk cannot fill them.
        ...(sourceMissing ? [{ id: `${sectionId}-source-ed`, text: "Choose the referral source" }] : []),
        ...(originMissing ? [{ id: `${sectionId}-origin`, text: originError }] : []),
        ...(sendingTeamMissing ? [{ id: `${sectionId}-sending`, text: "Record the referring community service" }] : []),
        ...(legalStatus === ""
          ? [{ id: `${sectionId}-refLegalSelect`, text: LEGAL_STATUS_UNANSWERED.replace(/\.$/u, "") }]
          : []),
        ...(securityUnanswered ? [{ id: `${sectionId}-security`, text: "Choose the bed security" }] : []),
        ...(!community && !URGENCY_LEVELS.some((tier) => String(tier) === urgency)
          ? [{ id: `${sectionId}-urgency`, text: "Choose the referral urgency" }]
          : []),
        ...(community ? documentationProblems(documentation, `${sectionId}-refdocs`, true) : []),
        ...(doctorNote.length > reasonRoom
          ? [{ id: "refDocInput", text: `Shorten the reason for referral to ${reasonRoom} characters or fewer` }]
          : []),
        ...(storyError() ? [{ id: `${sectionId}-refSummaryText`, text: storyError()!.replace(/\.$/u, "") }] : []),
        ...(genderUnanswered ? [{ id: `${sectionId}-gender`, text: GENDER_UNANSWERED.replace(/\.$/u, "") }] : []),
        ...(destType === "ed" && edArrivalWrong
          ? [{ id: `${sectionId}-ed-arrival`, text: `${TIME_FIELD_ERROR}, for the expected arrival, or clear it` }]
          : []),
        ...(riskUnanswered ? [{ id: `${sectionId}-risk`, text: RISK_ANSWER_NEEDED.replace(/\.$/u, "") }] : []),
      ]
    : [];
  // WS-01: said before Send, so the referrer knows the ward cannot accept until a coordinator reviews.
  const genderReview =
    destType === "ward" && !genderUnanswered && genderReviewNeeded(referralGenderOf(referralGender), referralSex);
  return (
    <div
      id={`${sectionId}-referral`}
      className={styles.sectionPanel}
      hidden={previewOpen || confirmationOpen || activeSection !== "referral"}
    >
      <StepErrors items={problems} action="before the next step" />
      {/* F45 (Q3, 26 Dec 2026): the signed triage opens here to read; it fills nothing in. */}
      <FromTriageCard patientId={s.patientRecord?.id} />
      {community ? <CommunityPurposeAndFollowUp s={s} /> : null}
      <section className={styles.refCard}>
        <CardHead icon={MapPin} title="From">
          <span className={styles.asideText}>
            {sendingWard || senderMissing
              ? "Ward referral"
              : sourceKind === "ed"
                ? "Emergency referral"
                : sourceKind === "community"
                  ? "Community referral"
                  : "Source not recorded"}
          </span>
        </CardHead>
        <div className={styles.cardBody}>
          {sendingWard ? (
            <p className={styles.sendingWardName} data-testid="ward-referral-drawer-sending-ward">
              {sendingWard.name}
            </p>
          ) : senderMissing ? (
            <p className={styles.asideText} data-testid="ward-referral-drawer-no-sending-ward">
              {NO_SENDING_WARD}
            </p>
          ) : s.ownTeam ? (
            <p className={styles.sendingWardName} data-testid="ward-referral-drawer-sending-team">
              {s.sendingTeam}
            </p>
          ) : (
            <div className={styles.fieldGrid}>
              <div className={styles.formField}>
                <div className={styles.fieldLabelRow}>
                  <span className={styles.required} id={`${sectionId}-source`}>
                    Source
                  </span>
                </div>
                <div className={styles.segmented} role="group" aria-labelledby={`${sectionId}-source`}>
                  {(["ed", "community"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      id={`${sectionId}-source-${kind}`}
                      aria-pressed={sourceKind === kind}
                      onClick={() => {
                        if (kind === sourceKind) return;
                        setSourceKind(kind);
                        // Finding 46: back on Emergency, an ED desk's own department comes back.
                        setOriginSiteCode(
                          (kind === "ed" ? deskOriginSite : undefined) ??
                            (sourceKind === "" && isListedOrigin(originSiteCode, kind) ? originSiteCode : ""),
                        );
                      }}
                    >
                      {kind === "community" ? "Community" : "Emergency"}
                    </button>
                  ))}
                </div>
                {attempted.referral && sourceMissing ? <InlineError>Choose the referral source</InlineError> : null}
              </div>
              <Field
                label={sourceKind === "ed" ? "Referring emergency department" : "Referring service location"}
                htmlFor={`${sectionId}-origin`}
                required
                error={attempted.referral && originMissing ? originError : null}
              >
                <SelectBox fullText={s.originLabel || undefined}>
                  <select
                    autoComplete="off"
                    id={`${sectionId}-origin`}
                    className={styles.fieldSelect}
                    value={originSiteCode}
                    disabled={sourceMissing || !!deskOriginSite}
                    onChange={(e) => setOriginSiteCode(e.target.value)}
                  >
                    <option value="">Choose location</option>
                    {siteDirectory
                      .filter((site) => sourceKind !== "ed" || site.emergencyDepartment)
                      .map((site) => (
                        <option key={site.code} value={site.code}>
                          {sourceKind === "ed" ? site.emergencyDepartment?.name : site.name}
                        </option>
                      ))}
                  </select>
                </SelectBox>
                <CarriedNote note={s.siteNote} field="origin" />
              </Field>
              {sourceKind === "community" && (
                <Field
                  label="Referring community service"
                  htmlFor={`${sectionId}-sending`}
                  required
                  wide
                  error={attempted.referral && sendingTeamMissing ? "Record the referring community service" : null}
                >
                  <input
                    id={`${sectionId}-sending`}
                    className={styles.fieldInput}
                    list={`${sectionId}-teams`}
                    autoComplete="off"
                    autoCorrect="off"
                    value={sendingTeam}
                    maxLength={200}
                    onChange={(e) => setSendingTeam(e.target.value)}
                  />
                </Field>
              )}
            </div>
          )}
        </div>
      </section>

      <section className={styles.refCard}>
        <CardHead icon={Shield} title={community ? "Legal status" : "Legal status and urgency"} />
        <div className={styles.cardBody}>
          <div className={styles.fieldGrid} data-layout={community ? undefined : "wide-narrow"}>
            <Field
              label="Legal status"
              htmlFor={`${sectionId}-refLegalSelect`}
              required
              error={attempted.referral && legalStatus === "" ? LEGAL_STATUS_UNANSWERED.replace(/\.$/u, "") : null}
            >
              <SelectBox>
                <select
                  autoComplete="off"
                  className={styles.fieldSelect}
                  id={`${sectionId}-refLegalSelect`}
                  value={legalStatus}
                  onChange={(e) => setLegalStatus(e.target.value)}
                >
                  {/* LEGAL-REF (Josh, 5 Nov 2026): unanswered until someone chooses, and "Not yet
                      recorded" counts as an answer. */}
                  {legalStatus === "" ? (
                    <option value="" disabled>
                      Choose legal status
                    </option>
                  ) : null}
                  {/* The record's own status stays selectable even when it is not one of the usual
                              choices, so the select never shows a different status from the one recorded. */}
                  {legalStatus !== "" &&
                  legalStatus !== "Voluntary" &&
                  legalStatus !== LEGAL_STATUS_NOT_YET_RECORDED &&
                  !LEGAL_STATUS_FORM_CODES.some((code) => legalStatus === `Form ${code}`) ? (
                    <option value={legalStatus}>
                      {legalStatus.startsWith("Form ") ? legalStatusOptionLabel(legalStatus.slice(5)) : legalStatus}
                    </option>
                  ) : null}
                  {LEGAL_STATUS_FORM_CODES.map((code) => (
                    <option key={code} value={`Form ${code}`}>
                      {legalStatusOptionLabel(code)}
                    </option>
                  ))}
                  <option value="Voluntary">Voluntary</option>
                  <option value={LEGAL_STATUS_NOT_YET_RECORDED}>{LEGAL_STATUS_NOT_YET_RECORDED}</option>
                </select>
              </SelectBox>
              <CarriedNote note={carriedNotes.legalStatus} field="legal" />
              {recordedWardLegal && legalStatus === "" ? (
                <p className={styles.fieldHint} data-testid="ward-referral-drawer-recorded-legal">
                  On record: {recordedWardLegal}{" "}
                  <Button type="button" onClick={() => setLegalStatus(recordedWardLegal)}>
                    Confirm
                  </Button>
                </p>
              ) : null}
            </Field>
            {community ? null : (
              <fieldset className={styles.radioField}>
                <legend className={styles.required}>Bed security</legend>
                <div className={styles.segmented}>
                  {(["Secure", "Open"] as const).map((level) => (
                    <label key={level} data-selected={security === level}>
                      <input
                        id={level === "Secure" ? `${sectionId}-security` : undefined}
                        type="radio"
                        name={`${sectionId}-security`}
                        value={level}
                        checked={security === level}
                        onChange={() => {
                          setSecurity(level);
                          setSelectedUnitIds([]);
                        }}
                      />
                      {securityWord(level)}
                    </label>
                  ))}
                </div>
                <CarriedNote note={carriedNotes.security} field="security" />
                {attempted.referral && securityUnanswered ? <InlineError>Choose the bed security</InlineError> : null}
              </fieldset>
            )}
          </div>
          {community ? null : (
            <fieldset className={styles.radioField}>
              <legend className={styles.required}>Urgency</legend>
              <div className={styles.tierGrid}>
                {URGENCY_LEVELS.map((level, index) => {
                  const words = urgencyTierLabel(level).split(" · ")[1] ?? "";
                  return (
                    <label key={level} className={styles.tierTile} data-selected={urgency === String(level)}>
                      <input
                        id={index === 0 ? `${sectionId}-urgency` : undefined}
                        type="radio"
                        name={`${sectionId}-urgency`}
                        value={String(level)}
                        aria-label={urgencyTierLabel(level)}
                        checked={urgency === String(level)}
                        onChange={() => setUrgency(String(level))}
                      />
                      <span className={styles.tierDigit} data-tier={level} aria-hidden="true">
                        {level}
                      </span>
                      <span className={styles.tierWords}>{words.charAt(0).toUpperCase() + words.slice(1)}</span>
                    </label>
                  );
                })}
              </div>
              {attempted.referral && !URGENCY_LEVELS.some((tier) => String(tier) === urgency) ? (
                <InlineError>Choose the referral urgency</InlineError>
              ) : null}
            </fieldset>
          )}
        </div>
      </section>
      {community ? (
        <DocumentationPanel
          key={activePatientKey}
          draft={documentation}
          onChange={setDocumentation}
          clearanceOnly
          showErrors={attempted.referral}
          idBase={`${sectionId}-refdocs`}
        />
      ) : null}

      <section className={styles.refCard}>
        <CardHead icon={Activity} title="Clinical presentation" />
        <div className={styles.cardBody}>
          <div className={styles.fieldGrid}>
            <Field
              label="Reason for referral"
              htmlFor="refDocInput"
              wide
              hint={reasonNoteRequired ? undefined : "optional"}
              error={doctorNote.length > reasonRoom ? `Shorten to ${reasonRoom} characters or fewer` : null}
            >
              <input
                autoComplete="off"
                type="text"
                className={styles.fieldInput}
                id="refDocInput"
                maxLength={reasonRoom}
                placeholder="Why this service is needed"
                autoCorrect="off"
                autoCapitalize="sentences"
                enterKeyHint="done"
                value={doctorNote}
                onChange={(e) => setDoctorNote(e.target.value)}
                data-gramm="false"
                data-enable-grammarly="false"
                spellCheck={false}
              />
            </Field>
          </div>
          <fieldset className={styles.radioField}>
            <legend className={styles.required}>
              Risk flags <span className={styles.fieldHint}>select all active</span>
            </legend>
            <div className={styles.checkGrid}>
              {riskFlagsOffered(s.effectiveCohort, riskFlags).map((key) => (
                <label key={key} className={styles.checkChip} data-checked={!!riskFlags[key]}>
                  <input
                    id={key === Object.keys(RISK_FLAG_LABELS)[0] ? `${sectionId}-risk` : undefined}
                    type="checkbox"
                    checked={!!riskFlags[key]}
                    onChange={() => toggleRisk(key)}
                  />
                  {RISK_FLAG_LABELS[key]}
                </label>
              ))}
              {/* D-332 item 4: the explicit answer, exclusive with the ticks. */}
              <label className={styles.checkChip} data-checked={!!riskFlags[NO_KNOWN_RISKS_KEY]}>
                <input
                  type="checkbox"
                  checked={!!riskFlags[NO_KNOWN_RISKS_KEY]}
                  onChange={() => toggleRisk(NO_KNOWN_RISKS_KEY)}
                  data-testid="ward-referral-no-known-risks"
                />
                {NO_KNOWN_RISKS_LABEL}
              </label>
            </div>
            {attempted.referral && riskUnanswered ? <InlineError>{RISK_ANSWER_NEEDED}</InlineError> : null}
          </fieldset>
        </div>
        <ReferralFold
          title="More clinical detail"
          holds={community ? "Diagnosis and story" : "ATS, diagnosis and story"}
          added={
            (atsCategory === undefined || community ? 0 : 1) +
            (provisionalDiag ? 1 : 0) +
            (clinicalSummary.trim() ? 1 : 0)
          }
          invalid={attempted.referral && !!storyError()}
          testId="ward-referral-fold-clinical"
        >
          <div className={styles.fieldGrid}>
            {community ? null : (
              <Field
                label="ATS category"
                htmlFor={`${sectionId}-atsCategory`}
                hint="ED triage. It does not change BedChart urgency."
              >
                <SelectBox>
                  <select
                    autoComplete="off"
                    id={`${sectionId}-atsCategory`}
                    data-testid="ward-referral-drawer-atsCategory"
                    className={styles.fieldSelect}
                    value={atsCategory ?? ""}
                    onChange={(event) =>
                      setAtsCategory(ATS_CATEGORIES.find((category) => String(category) === event.target.value))
                    }
                  >
                    <option value="">ATS not recorded</option>
                    {ATS_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        ATS {category}
                      </option>
                    ))}
                  </select>
                </SelectBox>
              </Field>
            )}
            <Field label="Provisional diagnosis" htmlFor={`${sectionId}-refDiagSelect`}>
              <SelectBox>
                <select
                  autoComplete="off"
                  className={styles.fieldSelect}
                  id={`${sectionId}-refDiagSelect`}
                  value={provisionalDiag}
                  onChange={(e) => setProvisionalDiag(e.target.value)}
                >
                  <option value="">Not recorded</option>
                  {TENTATIVE_DIAGNOSIS_BLOCKS.map((block) => (
                    <option key={block.code} value={block.code}>
                      {block.label}
                    </option>
                  ))}
                </select>
              </SelectBox>
            </Field>
            <Field
              label="Patient story"
              htmlFor={`${sectionId}-refSummaryText`}
              hint={`${clinicalSummary.length}/10000`}
              wide
            >
              <textarea
                autoComplete="off"
                className={styles.clinicalTextarea}
                id={`${sectionId}-refSummaryText`}
                maxLength={10000}
                rows={2}
                placeholder="What changed today, history, current treatment"
                value={clinicalSummary}
                onChange={(e) => setClinicalSummary(e.target.value)}
                data-gramm="false"
                data-enable-grammarly="false"
                spellCheck={false}
              />
            </Field>
          </div>
        </ReferralFold>
      </section>
      {destType === "ward" && (
        <section className={styles.refCard}>
          <CardHead icon={BedSingle} title="Bed requirements" />
          <div className={styles.cardBody}>
            <div className={styles.fieldGrid} data-layout="three">
              {!showIdentityQuestions && (
                <div className={styles.formField} data-testid="ward-referral-identity-on-record">
                  <div className={styles.fieldLabelRow}>
                    <span>Sex and gender</span>
                  </div>
                  <span className={styles.identityOnRecord}>
                    {referralSex} · {referralGender}, from the patient record
                  </span>
                  <button type="button" className={styles.textLink} onClick={() => setIdentityOpen(true)}>
                    Change
                  </button>
                </div>
              )}
              {onRecordLine && (
                <div className={styles.formField} data-testid="ward-referral-identity-on-record">
                  <div className={styles.fieldLabelRow}>
                    <span>{sexFromRecord ? "Recorded sex" : "Gender identity"}</span>
                  </div>
                  <span className={styles.identityOnRecord}>
                    {sexFromRecord ? referralSex : genderLabel(referralGender)}, from the patient record
                  </span>
                  <button type="button" className={styles.textLink} onClick={() => setIdentityOpen(true)}>
                    Change
                  </button>
                </div>
              )}
              {showIdentityQuestions && (
                <>
                  {askSex && (
                    <Field label="Recorded sex" htmlFor={`${sectionId}-sex`}>
                      <SelectBox>
                        <select
                          autoComplete="off"
                          id={`${sectionId}-sex`}
                          className={styles.fieldSelect}
                          value={referralSex}
                          onChange={(e) => setReferralSex(e.target.value as RecordedSex)}
                        >
                          {RECORDED_SEXES.map((sex) => (
                            <option key={sex}>{sex}</option>
                          ))}
                        </select>
                      </SelectBox>
                    </Field>
                  )}
                  {/* WS-01 (workflow speed audit, 26 Oct 2026): gender decides which bed, so it is asked
                  before Send. "Not yet recorded" is a real answer; leaving it unanswered is not. */}
                  {askGender && (
                    <Field
                      label="Gender identity"
                      htmlFor={`${sectionId}-gender`}
                      required
                      error={attempted.referral && genderUnanswered ? GENDER_UNANSWERED : null}
                    >
                      <SelectBox>
                        <select
                          autoComplete="off"
                          id={`${sectionId}-gender`}
                          className={styles.fieldSelect}
                          value={referralGender}
                          onChange={(e) => setReferralGender(e.target.value as ReferralGenderAnswer)}
                          data-testid="ward-referral-gender"
                        >
                          <option value="">Choose a gender</option>
                          <option value={REFERRAL_GENDER_NOT_RECORDED}>Not yet recorded</option>
                          {REFERRAL_GENDERS.map((gender) => (
                            <option key={gender} value={gender}>
                              {genderLabel(gender)}
                            </option>
                          ))}
                        </select>
                      </SelectBox>
                    </Field>
                  )}
                </>
              )}
              <div className={styles.formField}>
                <div className={styles.fieldLabelRow}>
                  <span id={`${sectionId}-acuity`}>High-acuity nursing</span>
                </div>
                <span className={styles.switchRow}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={highAcuity}
                    aria-labelledby={`${sectionId}-acuity`}
                    className={styles.switch}
                    onClick={() => setHighAcuity((on) => !on)}
                  />
                  <span aria-hidden="true">{highAcuity ? "On" : "Off"}</span>
                </span>
                <CarriedNote note={carriedNotes.highAcuity} field="acuity" />
              </div>
            </div>
            {genderReview ? (
              <p className={styles.reviewNote} role="note" data-testid="ward-referral-gender-review">
                <StatusGlyph tone="warning" size={9} />
                Gender or recorded sex is not female or male, or not yet recorded. A single-sex ward cannot accept until
                a coordinator records a reason after checking with the ward.
              </p>
            ) : null}
          </div>
        </section>
      )}
      <ReferralAlternativesGroup sectionId={sectionId} a={s.alternatives} />
      {destType === "ed" && (
        <section className={styles.refCard} data-testid="ward-referral-needs">
          <ReferralFold
            icon={Ambulance}
            title="ED needs"
            holds="How they are coming, medical review first, expected arrival"
            added={
              (edNeeds.comingBy ? 1 : 0) +
              (edNeeds.medicalReviewFirst === undefined ? 0 : 1) +
              (edNeeds.expectedArrival ? 1 : 0)
            }
            invalid={attempted.referral && edArrivalWrong}
            testId="ward-referral-fold-ed-needs"
          >
            <div className={styles.fieldGrid}>
              <Choice
                legend="Coming by"
                name={`${sectionId}-coming-by`}
                options={ED_ARRIVAL_MODES}
                value={edNeeds.comingBy}
                onChange={(comingBy) => setEdNeeds((n) => ({ ...n, comingBy }))}
              />
              <Choice
                legend="Medical review before psychiatry"
                name={`${sectionId}-medical-first`}
                options={YES_NO}
                value={yesNo(edNeeds.medicalReviewFirst)}
                onChange={(v) => setEdNeeds((n) => ({ ...n, medicalReviewFirst: v === "Yes" }))}
              />
              <Field
                label={`Expected arrival, ${zone}`}
                htmlFor={`${sectionId}-ed-arrival`}
                hint="HH:MM or am/pm"
                error={attempted.referral && edArrivalWrong ? TIME_FIELD_ERROR : null}
              >
                <TimeField
                  id={`${sectionId}-ed-arrival`}
                  // A kit control: the drawer Field links only native ones, so name the hint and error here.
                  aria-describedby={
                    attempted.referral && edArrivalWrong
                      ? `${sectionId}-ed-arrival-hint ${sectionId}-ed-arrival-error`
                      : `${sectionId}-ed-arrival-hint`
                  }
                  invalid={attempted.referral && edArrivalWrong}
                  // The drawer Field above draws the error once the step is tried, so the box draws none.
                  errorText={false}
                  value={edNeeds.expectedArrival ?? ""}
                  onValueChange={(time) => setEdNeeds((n) => ({ ...n, expectedArrival: time || undefined }))}
                  // PR #1474 review: typed but not a real time blocks Send until fixed or cleared (empty stays optional).
                  onTextChange={(text) => setEdArrivalWrong(text.trim() !== "" && parseTypedTime(text) === null)}
                />
              </Field>
            </div>
          </ReferralFold>
        </section>
      )}
    </div>
  );
}
