import { securityWord } from "@/components/ward-management/ward-model-vocabulary";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { createContext, useContext, type ComponentProps } from "react";

import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import type { ResolvedPatientInfo } from "@/components/ward-management/ward-patient-resolver";
import { Badge, Drawer, StatusGlyph, durMinutes } from "@/components/wf";
import { patientFitLine, type ReferralFit } from "./ward-referral-fit";
import styles from "./ward-home-tab.module.css";
import { ED_ARRIVAL_NOT_RECORDED, inEdWaitText, minutesInEd } from "@/components/ward-management/ward-shared-figures";
import { originName as movementOriginName } from "@/components/ward-management/ward-movement-origin";

// The full referral loads when a ward opens it, so its sections and the seeded referral details
// stay out of the ward page's first script.
const LazyReferralDetailDrawer = dynamic(
  withLoadRetry(() => import("./ward-referral-detail").then((module) => module.WardReferralDetailDrawer)),
  { ssr: false, loading: () => <ReferralDrawerLoading /> },
);

type ReferralDrawerProps = ComponentProps<typeof LazyReferralDetailDrawer>;
const OpeningReferral = createContext<ReferralDrawerProps | null>(null);

/**
 * While the referral's script arrives on a slow phone, the drawer opens at once and says so, rather
 * than the tap appearing to do nothing (PC review, 27 Oct 2026). It can be closed while it waits.
 */
function ReferralDrawerLoading() {
  const props = useContext(OpeningReferral);
  if (!props) return null;
  return (
    <Drawer
      open
      onClose={props.onClose}
      title={props.identity.formalName}
      description={`Referral to ${props.unit.name}`}
    >
      <p role="status" data-testid="ward-referral-drawer-loading">
        Opening the referral…
      </p>
    </Drawer>
  );
}

export function WardReferralDetailDrawer(props: ReferralDrawerProps) {
  return (
    <OpeningReferral.Provider value={props}>
      <LazyReferralDetailDrawer {...props} />
    </OpeningReferral.Provider>
  );
}

/**
 * Who is coming, on the overview's incoming card. Josh, 22 Oct 2026: a ward sees the patient's name
 * and UMRN before it answers, and the name opens the full referral. Never where else the patient was
 * referred (FD-23), and never the WF journey number.
 */
export function AwaitingIdentity({
  movement,
  person,
  now,
  onOpen,
}: {
  movement: Movement;
  person: ResolvedPatientInfo;
  now: Instant;
  onOpen: () => void;
}) {
  // Opted out of the React Compiler, as ward-screen-tab-sections.tsx is: memoising this small card
  // part changed nothing visible but added to the ward page's phone download (script-budget.json).
  "use no memo";
  const originName = movementOriginName(movement);
  return (
    <div className={styles.awaitingIdentity}>
      <span className={styles.awaitingGlyph}>
        <StatusGlyph tone="neutral" size={9} />
      </span>
      <span className={styles.awaitingNameLine}>
        <button
          type="button"
          className={styles.awaitingNameButton}
          data-testid={`ward-incoming-open-${movement.id}`}
          aria-haspopup="dialog"
          onClick={onOpen}
        >
          {person.formalName}
        </button>
        {/* Audit V1-38 (13 Dec 2026): the tier reads "T2", as Movements and the Agenda; the line below says it in words. */}
        <Badge variant="tag" size="sm" aria-hidden="true">
          T{movement.urgency}
        </Badge>
      </span>
      <span className={styles.awaitingMeta}>
        {[`Tier ${movement.urgency}`, person.umrn, movement.sex, movement.legalStatus].filter(Boolean).join(" · ")}
      </span>
      <span className={styles.awaitingMeta} data-testid={`ward-incoming-summary-${movement.id}`}>
        {[
          movement.cohort,
          `${securityWord(movement.security)} ward`,
          // Item 2c (D-296): no recorded ED arrival says so, never a raise-time wait.
          minutesInEd(movement, now) === undefined
            ? ED_ARRIVAL_NOT_RECORDED
            : `Waiting ${inEdWaitText(movement, now, durMinutes)}`,
          originName ? `Now at ${originName}` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </div>
  );
}

/**
 * The patient's fit and the ward's own state as two lines, so a stale bed count no longer reads as
 * the patient failing a placement check (Josh's screenshot, 22 Oct 2026).
 */
export function AwaitingFitLines({
  movementId,
  fit,
  wardLine,
  onUpdateBeds,
}: {
  movementId: string;
  fit: ReferralFit;
  wardLine: string | undefined;
  onUpdateBeds?: () => void;
}) {
  "use no memo";
  const issue = fit.patientIssues.length > 0 || wardLine !== undefined;
  return (
    <div
      className={styles.fitLines}
      data-testid={issue ? `ward-eligibility-warning-${movementId}` : `ward-fit-${movementId}`}
      data-level={fit.patientIssues.length > 0 ? "ineligible" : issue ? "ward" : "fits"}
    >
      <span className={styles.fitLine}>
        <span
          className={`${styles.fitDot} ${fit.patientIssues.length === 0 ? styles.fitDotOk : styles.fitDotWarn}`}
          aria-hidden="true"
        />
        <span>{patientFitLine(fit, true)}</span>
      </span>
      {wardLine ? (
        <span className={styles.fitLine}>
          <span className={`${styles.fitDot} ${styles.fitDotWarn}`} aria-hidden="true" />
          <span>
            {wardLine}{" "}
            {fit.wardIssues.some((ward) => ward.gate === "capacity_freshness") && onUpdateBeds ? (
              <button type="button" className={styles.fitLink} onClick={onUpdateBeds}>
                Update beds
              </button>
            ) : null}
          </span>
        </span>
      ) : null}
    </div>
  );
}
