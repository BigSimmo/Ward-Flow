"use client";

import { twoClocksText } from "@/components/ward-management/ward-two-clocks";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { ignoreUnavailableActivation, Button, Drawer, durMinutes } from "@/components/wf";
import { calendarDateOf, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useSharedReadyLookup } from "@/components/ward-management/use-shared-ready";
import { DemoPhoneNumber } from "@/components/ward-management/demo-phone-number";
import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { tentativeDiagnosisPhrase } from "@/components/ward-management/ward-diagnosis";
import { legalFormNameLabelFirst } from "@/components/ward-management/ward-legal-forms";
import { eligibility, readyBedsFor, withReadyWords } from "@/components/ward-management/ward-eligibility";
import type { Movement, Unit } from "@/components/ward-management/ward-model";
import { uploadedFileLabel } from "@/components/ward-management/ward-uploaded-file";
import { referralChartLabel } from "@/components/ward-management/referrals/referral-document-links";
import { observationSummary } from "@/components/ward-management/ward-observation";
import type { ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { patientAgeYears } from "@/components/ward-management/ward-patients";
import {
  seededReferralDossier,
  type DossierDocument,
  type DossierRow,
  type ReferralDossier,
} from "@/components/ward-management/ward-referral-dossier-seed";
import { originName } from "@/components/ward-management/ward-movement-origin";
import { formatReferralIntakeTime } from "@/components/ward-management/ward-referral-seed-time";
import {
  CLEARANCE_CHECK_LABELS,
  CLEARANCE_CHECKS,
  CLEARANCE_STATUS_LABELS,
  transportLabel,
  type ReferralIntakeDetails,
} from "@/components/ward-management/referrals/referral-submission";
import { ReferralAlsoOpen } from "@/components/ward-management/referrals/referral-also-open";
import { documentLabel } from "@/components/ward-management/referrals/referral-document-links";
import type { WardReferralInboxEntry } from "@/components/ward-management/referrals/referral-inbox";
import { riskFlagLabel, riskFlagsWords, withRecordedGuardian } from "@/components/ward-management/referral-risk-flags";
import { observationStaffOnWard } from "@/components/ward-management/ward-admissions";
import { FIT_TO_CHECK_HEADING, fitToCheck, oneToOneStaffRow, referralFit, type ReferralFit } from "./ward-referral-fit";
import { WardReferralNotices } from "./ward-referral-notices";
import styles from "./ward-referral-detail.module.css";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

const NOT_RECORDED = "Not recorded on this referral.";
/** PJ-07: the journey began with a referral to somebody else, which holds these details. */
const HELD_EARLIER = "Held on an earlier referral, not shown here";
const HeldEarlier = createContext(false);

export type WardReferralDetailProps = {
  movement: Movement;
  now: Instant;
  identity: ResolvedPatientInfo;
  ageYears?: number;
  /** The submitted intake from this ward's own inbox entry, which never names another destination. */
  intake?: ReferralIntakeDetails;
  dossier?: ReferralDossier;
  fit: ReferralFit;
  /** 16b: one-to-one staff in use on this ward and what it is staffed for, a fact under To check. */
  oneToOne?: { used: number; staffed: number };
  onUpdateBeds?: () => void;
  /** Q27b and Q27d: the locked ward reminder and the sender's listed reasons, at the top. */
  notices?: ReactNode;
  /** The patient story and later corrections, from the ward's own inbox entry (R2-13-05, R2-37-7). */
  history?: string;
  corrections?: WardReferralInboxEntry["corrections"];
  /** The ward has said yes, so the bed checks it answered on are left out. */
  accepted?: boolean;
  /** PJ-07: the referral this journey names is not one sent to this ward, so its details are not shown. */
  heldEarlier?: boolean;
};

function Rows({ rows }: { rows: DossierRow[] }) {
  return (
    <dl className={styles.rows}>
      {rows.map((row) => (
        <div key={row.label} className={styles.row}>
          <dt>{row.label}</dt>
          <dd>{row.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <section className={styles.section} aria-label={title} data-testid={testId}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {children}
    </section>
  );
}

function Empty() {
  return <p className={styles.muted}>{useContext(HeldEarlier) ? `${HELD_EARLIER}.` : NOT_RECORDED}</p>;
}

/** R2-13-12 (26 Dec 2026): the referral form has no question for this, so nothing was left out. */
function NotAsked() {
  return <p className={styles.muted}>Not asked on the referral form.</p>;
}

function dobWords(dateOfBirth: string | undefined): string | undefined {
  if (!dateOfBirth) return undefined;
  const [year, month, day] = dateOfBirth.slice(0, 10).split("-");
  return `DOB ${day}/${month}/${year}`;
}

/** A time after the journey opened, only when it is not in the future of the board clock. */
function timeAfter(movement: Movement, minutes: number | undefined, now: Instant): string | undefined {
  if (minutes === undefined) return undefined;
  const at = movement.openedAt + minutes;
  return at <= now ? formatInstantWithDay(at, now) : undefined;
}

function DocumentViewer({ document, onBack }: { document: DossierDocument; onBack: () => void }) {
  return (
    <div className={styles.viewer} data-testid="ward-referral-document-viewer">
      <div className={styles.viewerBar}>
        <Button variant="sec" size="sm" type="button" onClick={onBack}>
          Back to referral
        </Button>
        <span className={styles.muted}>
          {document.title} · {document.pages} {document.pages === 1 ? "page" : "pages"}
        </span>
      </div>
      <article className={styles.page} aria-label={document.title}>
        <span className={styles.watermark} aria-hidden="true">
          SYNTHETIC
          <br />
          NOT A REAL PATIENT
        </span>
        <p className={styles.pageHead}>Synthetic demonstration document · {document.author}</p>
        <h4 className={styles.pageTitle}>{document.title}</h4>
        {document.paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </article>
    </div>
  );
}

/**
 * Everything on a referral a ward may see (Josh, 22 Oct 2026), and nothing that says where else
 * the patient was referred. Engine facts come from the journey and the patient record, the
 * submitted intake from the ward's own inbox entry, and the seeded journeys' synthetic details
 * from `ward-referral-dossier-seed.ts`.
 */
export function WardReferralDetail({
  movement,
  now,
  identity,
  ageYears,
  intake,
  dossier,
  fit,
  oneToOne,
  onUpdateBeds,
  history,
  corrections,
  accepted = false,
  notices,
  heldEarlier = false,
}: WardReferralDetailProps) {
  const { dayZero } = useWardFlowSelect("dayZero");
  const zone = useClockZoneLabel();
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const patient = identity.patient;
  // Ward projections do not expose another ward's stay. Never turn that missing link into an ED.
  const origin =
    movement.originUnitId || (!movement.sourceAdmissionId && (movement.originEdId || movement.originCommunity))
      ? originName(movement)
      : undefined;
  const openDocument = dossier?.documents.find((document) => document.id === openDocumentId);

  if (openDocument) return <DocumentViewer document={openDocument} onBack={() => setOpenDocumentId(null)} />;

  // Q28f: a guardian on the patient record shows beside the referral's own flags.
  const riskFlags = withRecordedGuardian(intake?.riskFlags ?? dossier?.riskFlags ?? [], identity.patient) ?? [];
  // 16b: the ward's one-to-one staffing sits beside the person's observation level.
  const toCheck = fitToCheck(movement, intake, dossier, now, riskFlagLabel).flatMap((row) =>
    row.key === "observation" && oneToOne ? [row, oneToOneStaffRow(oneToOne.used, oneToOne.staffed)] : [row],
  );
  // Escort need and observation are the journey's own, so only these two can be on the earlier referral.
  const checkWords = (row: (typeof toCheck)[number]) =>
    heldEarlier && row.value === "Not recorded" && (row.key === "risk" || row.key === "clearance")
      ? HELD_EARLIER
      : row.value;
  const reason = intake?.reasonForReferral ?? dossier?.reasonForReferral;
  const diagnosis = tentativeDiagnosisPhrase(movement.tentativeDiagnosis ?? null) ?? dossier?.workingDiagnosis;
  // Audit 24-1 A-03: the chip reads recorded facts only, as the answer card does. The seeded
  // referral letter's "cleared by" is never a recorded clearance.
  const cleared = movement.medicalClearance?.cleared ?? intake?.medicalClearance.cleared ?? false;
  const referrer = intake?.referrer ?? dossier?.referrer;
  const cto = patient?.communityTreatmentOrder;

  const legalRows: DossierRow[] = [
    {
      label: "Legal status",
      detail: movement.legalForm
        ? `${movement.legalStatus}. ${legalFormNameLabelFirst(movement.legalForm)}.`
        : `${movement.legalStatus}. No form recorded.`,
    },
    ...(movement.legalFormReceivedAt === undefined
      ? []
      : [{ label: "Form received", detail: typedClock(movement.legalFormReceivedAt, now, dayZero) }]),
    ...(intake && intake.legalStatus !== movement.legalStatus
      ? [{ label: "On the referral", detail: intake.legalStatus }]
      : []),
    // Audit 24-1 A-04: recorded-only wording. Ward Flow computes no Act time or expiry.
    {
      label: "CTO",
      detail: !cto ? "None recorded" : cto.endedAt === undefined ? `Form ${cto.form} in force` : "No CTO in force",
    },
    ...(dossier?.legal ?? []),
  ];

  const clearanceRows: DossierRow[] = [];
  if (movement.medicalClearance)
    clearanceRows.push({
      label: "Status",
      detail: `${movement.medicalClearance.cleared ? "Cleared" : "Not cleared"} at ${formatInstantWithDay(movement.medicalClearance.at, now)}`,
    });
  else if (intake)
    clearanceRows.push({
      label: "Status",
      detail: intake.medicalClearance.cleared
        ? "Cleared"
        : `Not yet cleared${intake.medicalClearance.expectedAt ? `, expected ${formatReferralIntakeTime(intake.medicalClearance.expectedAt, intake.medicalClearance, dayZero, undefined, zone)}` : ""}`,
    });
  else {
    // Audit 24-1 A-03: no recorded clearance reads "Not recorded", as the answer card says. The
    // referral letter's own words stay, labelled as such, with no time invented for them.
    clearanceRows.push({ label: "Status", detail: heldEarlier ? HELD_EARLIER : "Not recorded" });
    if (dossier?.medicalClearance.clearedBy)
      clearanceRows.push({
        label: "Referral letter says",
        detail: `Cleared by ${dossier.medicalClearance.clearedBy}. Not a recorded clearance.`,
      });
  }
  if (intake?.clearanceChecklist) {
    for (const check of CLEARANCE_CHECKS) {
      const status = intake.clearanceChecklist[check];
      if (status) clearanceRows.push({ label: CLEARANCE_CHECK_LABELS[check], detail: CLEARANCE_STATUS_LABELS[status] });
    }
  } else if (dossier) {
    for (const check of dossier.medicalClearance.checks)
      clearanceRows.push({
        label: check.label,
        detail: `${check.status === "done" ? "Done" : check.status === "pending" ? "Pending" : "Not indicated"}${check.detail ? `. ${check.detail}` : ""}`,
      });
  }
  const clearanceContact =
    intake?.medicalClearance.contactName !== undefined
      ? `${intake.medicalClearance.contactName}${intake.medicalClearance.contactPhone ? ` · ${intake.medicalClearance.contactPhone}` : ""}`
      : dossier?.medicalClearance.contact;
  if (clearanceContact) clearanceRows.push({ label: "ED contact", detail: clearanceContact });

  const supportRows: DossierRow[] = [
    ...(dossier?.supports ?? []),
    ...(patient?.generalPractitioner ? [{ label: "GP", detail: patient.generalPractitioner }] : []),
    ...(patient?.aboriginalOrTorresStraitIslanderStatus
      ? [{ label: "Aboriginal or Torres Strait Islander", detail: patient.aboriginalOrTorresStraitIslanderStatus }]
      : []),
    ...(patient?.interpreterLanguage ? [{ label: "Interpreter", detail: patient.interpreterLanguage }] : []),
    // R2-37-8: shown only when somebody recorded the request, never inferred (D-104).
    ...(patient?.culturalSupportRequested
      ? [{ label: "Cultural support requested", detail: patient.culturalSupportRequested }]
      : []),
  ];

  const arrivalRows: DossierRow[] = [
    ...(dossier?.arrival ?? []),
    ...(intake?.arrival?.transport ? [{ label: "Transport", detail: transportLabel(intake.arrival.transport) }] : []),
    ...(intake?.arrival?.estimatedAt
      ? [
          {
            label: "Expected",
            detail: formatReferralIntakeTime(intake.arrival.estimatedAt, intake.arrival, dayZero, undefined, zone),
          },
        ]
      : []),
    ...(intake?.arrival?.reference.trim() ? [{ label: "Reference", detail: intake.arrival.reference.trim() }] : []),
  ];

  const timeline: { at: Instant; text: string }[] = [
    { at: movement.openedAt, text: origin ? `Movement opened from ${origin}` : "Movement opened; origin not recorded" },
    ...(movement.referredAt === undefined ? [] : [{ at: movement.referredAt, text: "Referred to your ward" }]),
    ...(movement.medicalClearance
      ? [
          {
            at: movement.medicalClearance.at,
            text: movement.medicalClearance.cleared ? "Medically cleared" : "Not medically cleared",
          },
        ]
      : []),
  ].sort((a, b) => a.at - b.at);

  const subLine = [
    ageYears === undefined ? undefined : String(ageYears),
    movement.sex,
    identity.umrn,
    dobWords(patient?.dateOfBirth),
    patient?.suburb,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <HeldEarlier.Provider value={heldEarlier}>
      <div className={styles.detail} data-testid={`ward-referral-detail-${movement.id}`}>
        <div className={styles.head}>
          <p className={styles.sub}>{subLine}</p>
          <div className={styles.chips}>
            <span className={styles.chip}>Tier {movement.urgency}</span>
            <span className={styles.chip}>{movement.legalStatus}</span>
            <span className={styles.chip}>{observationSummary(movement.observation)}</span>
            {cleared ? <span className={`${styles.chip} ${styles.chipGood}`}>Medically cleared</span> : null}
            {riskFlags.map((flag) => (
              <span key={flag} className={`${styles.chip} ${styles.chipRisk}`}>
                {riskFlagLabel(flag)}
              </span>
            ))}
          </div>
          <p className={styles.sub}>
            {/* Item 2c (D-296): no recorded ED arrival says so, never a raise-time wait. */}
            {twoClocksText(movement, now, durMinutes)} · {origin ? `Now at ${origin}` : "Origin not recorded"}
          </p>
        </div>

        {notices}
        {accepted ? null : (
          <div className={styles.fit} data-testid="ward-referral-fit">
            <div className={styles.fitRow}>
              <span
                className={`${styles.dot} ${fit.patientIssues.length === 0 ? styles.dotOk : styles.dotWarn}`}
                aria-hidden="true"
              />
              <div>
                {fit.patientIssues.length === 0 ? (
                  <>
                    <strong>Passes the {fit.patientTotal} patient checks.</strong>
                  </>
                ) : (
                  <>
                    <strong>Does not fit this ward.</strong> {fit.patientIssues.join(" ")}
                  </>
                )}
                <small>Checks: {fit.patientCheckNames.join(", ")}.</small>
              </div>
            </div>
            {/* D-187 item 9: recorded facts to check, never a fail and never counted above. */}
            <div className={styles.fitRow} data-testid="ward-referral-fit-to-check">
              <span className={styles.dot} aria-hidden="true" />
              <div>
                <strong>{FIT_TO_CHECK_HEADING}</strong>
                {toCheck.map((row) => (
                  <small key={row.key} data-testid={`ward-referral-fit-to-check-${row.key}`}>
                    {row.label}: {checkWords(row)}
                  </small>
                ))}
                {/* Josh, 13 Nov 2026 (go question 3): only when the recorded status needs it. */}
                {fit.authorisationToCheck ? (
                  <small data-testid="ward-referral-fit-to-check-authorisation">{fit.authorisationToCheck}</small>
                ) : null}
              </div>
            </div>
            {fit.wardIssues.length > 0 ? (
              <div className={styles.fitRow}>
                <span className={`${styles.dot} ${styles.dotWarn}`} aria-hidden="true" />
                <div>
                  <strong>
                    Your ward has {fit.wardIssues.length} {fit.wardIssues.length === 1 ? "thing" : "things"} to fix.
                  </strong>
                  {fit.wardIssues.map((issue) => (
                    <small key={issue.gate}>
                      {issue.text}{" "}
                      {issue.gate === "capacity_freshness" && onUpdateBeds ? (
                        <button type="button" className={styles.link} onClick={onUpdateBeds}>
                          Update beds
                        </button>
                      ) : null}
                    </small>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* R2-37-7: what the sender put right after sending, above the details it corrects. */}
        {corrections?.length ? (
          <Section title="Corrected" testId="ward-referral-corrections">
            <ul className={styles.timeline}>
              {corrections.map((correction, index) => (
                <li key={`${correction.at}-${index}`}>
                  <span>{formatInstantWithDay(correction.at, now)}</span>
                  <span>{correction.note}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section title="Reason for referral">{reason ? <p className={styles.text}>{reason}</p> : <Empty />}</Section>

        {history?.trim() ? (
          <Section title="Patient story" testId="ward-referral-story">
            <p className={styles.text}>{history.trim()}</p>
          </Section>
        ) : null}

        <Section title="Risk">
          {dossier ? (
            <Rows rows={dossier.risk} />
          ) : riskFlags.length ? (
            <p className={styles.text}>{riskFlags.map(riskFlagLabel).join(", ")}</p>
          ) : intake ? (
            // Q2 (26 Dec 2026): "No known risks" and "None ticked on the referral" are both answers.
            <p className={styles.text}>{riskFlagsWords([], intake.noKnownRisks)}</p>
          ) : (
            <Empty />
          )}
        </Section>

        <Section title="Legal">
          <Rows rows={legalRows} />
        </Section>

        <Section title="Observation">
          <Rows rows={[{ label: "Level", detail: observationSummary(movement.observation) }]} />
        </Section>

        <Section title="Medical clearance">{clearanceRows.length ? <Rows rows={clearanceRows} /> : <Empty />}</Section>

        <Section title="Physical health">
          {dossier?.physicalHealth.length ? <Rows rows={dossier.physicalHealth} /> : <NotAsked />}
        </Section>

        <Section title="Substance use">
          {dossier?.substanceUse.length ? <Rows rows={dossier.substanceUse} /> : <NotAsked />}
        </Section>

        <Section title="Medications">
          {dossier ? (
            <Rows
              rows={[
                { label: "Regular", detail: dossier.medications.regular.join(", ") },
                { label: "Given in ED", detail: dossier.medications.givenInEd },
              ]}
            />
          ) : (
            <NotAsked />
          )}
        </Section>

        <Section title="Working diagnosis">
          {diagnosis ? <p className={styles.text}>{diagnosis} Provisional.</p> : <Empty />}
          {dossier?.history ? <Rows rows={[{ label: "History", detail: dossier.history }]} /> : null}
        </Section>

        <Section title="Family and supports">{supportRows.length ? <Rows rows={supportRows} /> : <Empty />}</Section>

        <Section title="Referrer" testId="ward-referral-referrer">
          {referrer ? (
            <>
              <Rows
                rows={[
                  { label: "Name", detail: `${referrer.name}, ${referrer.role}` },
                  { label: "Where", detail: referrer.location },
                  { label: "Phone", detail: referrer.phone },
                  // Finding 44: the email is not required, so a blank one reads as not given.
                  { label: "Email", detail: referrer.email.trim() || "Not given" },
                ]}
              />
              <div className={styles.actions}>
                {/* A15-14: a demo number copies, it does not dial. */}
                <DemoPhoneNumber number={referrer.phone} label="Copy referrer's number" className={styles.action} />
              </div>
            </>
          ) : (
            <Empty />
          )}
        </Section>

        <Section title="Arrival">{arrivalRows.length ? <Rows rows={arrivalRows} /> : <Empty />}</Section>

        <Section title="Documents" testId="ward-referral-documents">
          {(dossier?.documents.length ?? 0) +
            (intake?.charts.length ?? 0) +
            (intake?.chartsToFollow?.length ?? 0) +
            (movement.uploadedForms?.length ?? 0) ===
          0 ? (
            <Empty />
          ) : (
            <ul className={styles.docs}>
              {dossier?.documents.map((document) => (
                <li key={document.id}>
                  <span className={styles.docMain}>
                    <strong>{document.title}</strong>
                    <span>
                      {document.pages} {document.pages === 1 ? "page" : "pages"} · {document.author}
                      {timeAfter(movement, document.addedAfterMinutes, now)
                        ? ` · ${timeAfter(movement, document.addedAfterMinutes, now)}`
                        : ""}
                    </span>
                  </span>
                  <Button variant="sec" size="sm" type="button" onClick={() => setOpenDocumentId(document.id)}>
                    View
                  </Button>
                </li>
              ))}
              {movement.uploadedForms?.map((form) => (
                <li key={form.id}>
                  <span className={styles.docMain}>
                    <strong>{form.formName}</strong>
                    <span>
                      {uploadedFileLabel(form)} · added {formatInstantWithDay(form.uploadedAt, now)}
                    </span>
                  </span>
                </li>
              ))}
              {intake?.charts.map((chart) => (
                <li key={chart.kind}>
                  <span className={styles.docMain}>
                    <strong>{referralChartLabel(chart)}</strong>
                    <span>Held by the sender.</span>
                  </span>
                </li>
              ))}
              {/* A27: a chart the sender marked to follow is named, so the ward sees it is still owed. */}
              {intake?.chartsToFollow?.map((kind) => (
                <li key={`${kind}-to-follow`}>
                  <span className={styles.docMain}>
                    <strong>{documentLabel(kind)}</strong>
                    <span>To follow, not attached yet.</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Timeline">
          <ul className={styles.timeline}>
            {timeline.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>
                <span>{formatInstantWithDay(entry.at, now)}</span>
                <span>{entry.text}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </HeldEarlier.Provider>
  );
}

/** The referral sheet's own Decline and Accept in principle, which act exactly as the card's do. */
function ReferralDetailFooter({
  movementId,
  blocked,
  onDecline,
  onAccept,
}: {
  movementId: string;
  blocked: string | undefined;
  onDecline: () => void;
  onAccept: () => void;
}) {
  return (
    <div className={styles.footerActions}>
      <Button
        variant="sec"
        size="md"
        disabledReason={blocked}
        reasonDisplay="tooltip"
        type="button"
        data-testid={`ward-referral-detail-decline-${movementId}`}
        onClick={blocked ? ignoreUnavailableActivation : onDecline}
      >
        Decline
      </Button>
      <Button
        variant="pri"
        size="md"
        disabledReason={blocked}
        reasonDisplay="tooltip"
        type="button"
        data-testid={`ward-referral-detail-accept-${movementId}`}
        onClick={blocked ? ignoreUnavailableActivation : onAccept}
      >
        Accept
      </Button>
    </div>
  );
}

export type WardReferralDetailDrawerProps = {
  movement: Movement;
  unit: Unit;
  now: Instant;
  identity: ResolvedPatientInfo;
  onClose: () => void;
  /** Why the ward cannot answer now, if it cannot. Decline and Accept act exactly as the card's do. */
  blocked?: string;
  /** Left out once the ward has accepted: the sheet is then for reading, with Close alone (R2-13-05). */
  onDecline?: () => void;
  onAccept?: () => void;
  onUpdateBeds?: () => void;
};

/** The referral as a side panel on a desk and a sheet on a phone. Loaded only when opened. */
export function WardReferralDetailDrawer({
  movement,
  unit,
  now,
  identity,
  onClose,
  blocked,
  onDecline,
  onAccept,
  onUpdateBeds,
}: WardReferralDetailDrawerProps) {
  const { dayZero, wardReferralInbox, admissions } = useWardFlowSelect("dayZero", "wardReferralInbox", "admissions");
  // FD-23: the ward's own inbox entry, the same source the referral tray reads, never the record.
  const entry = wardReferralInbox(unit.id).find((item) => item.id === movement.referralId);
  const intake = entry?.intake;
  const dossier = seededReferralDossier(movement.id, movement);
  const answering = onDecline !== undefined && onAccept !== undefined;
  // R2-4-6: the bed line names the shared Ready, the figure the ward header prints.
  const ready = useSharedReadyLookup();
  const verdict = withReadyWords(eligibility(movement, unit, now), readyBedsFor(unit, ready));
  const fit = referralFit(verdict.gates, unit, now);
  const ageYears = identity.patient ? patientAgeYears(identity.patient, calendarDateOf(now, dayZero)) : undefined;
  // Since D-79 this shows the name, UMRN and documents, so opening it is a record view (D-80).
  // Logged on the server in the signed-in shared workspace only; nothing in the local demo.
  const session = useContext(SharedSessionContext);
  // The patient this drawer already names, not the journey's link (archived D-14).
  const patientId = identity.patient?.id;
  useEffect(() => {
    if (patientId) session?.logRecordView(patientId, "referral");
  }, [session, patientId]);
  return (
    <Drawer
      open
      onClose={onClose}
      title={identity.formalName}
      description={answering ? `Referral to ${unit.name}` : `Referral to ${unit.name} · accepted`}
      footer={
        answering ? (
          <ReferralDetailFooter movementId={movement.id} blocked={blocked} onDecline={onDecline} onAccept={onAccept} />
        ) : (
          <Button variant="sec" size="md" type="button" onClick={onClose}>
            Close
          </Button>
        )
      }
      testId="ward-referral-detail-drawer"
    >
      <ReferralAlsoOpen id={movement.referralId ?? movement.id} />
      <WardReferralDetail
        movement={movement}
        now={now}
        identity={identity}
        ageYears={ageYears}
        intake={intake}
        dossier={dossier}
        fit={fit}
        oneToOne={{ used: observationStaffOnWard(unit.id, admissions), staffed: unit.speciallingCapacity }}
        onUpdateBeds={onUpdateBeds}
        history={entry?.history}
        corrections={entry?.corrections}
        accepted={!answering}
        heldEarlier={movement.referralId !== undefined && entry === undefined && dossier === undefined}
        notices={
          <WardReferralNotices movement={movement} unit={unit} choiceReasons={entry?.destination.choiceReasons} />
        }
      />
    </Drawer>
  );
}
