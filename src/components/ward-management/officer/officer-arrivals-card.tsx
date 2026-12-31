"use client";

// The transport officer screen's Arrivals card: every open job with a recorded ward ETA or booking
// estimate on one time axis. Split out of `officer-screen.tsx`, which calls it during render with
// the arrival figures it has already derived.
import { MapPin } from "lucide-react";
import { Card, CardBody, CardHead, EmptyState, StatusGlyph, cx } from "@/components/wf";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { transportEtaRemainingLabel } from "@/components/ward-management/ward-board-time-features";
import { type Movement } from "@/components/ward-management/ward-model";
import styles from "./officer.module.css";
import { ArrivalRows } from "./officer-arrival-rows";
import { pastWardEta } from "./officer-screen-helpers";

/** Fewer arrivals than this read as plain rows; the time chart starts here. */
const ARRIVALS_ON_CHART = 3;

/** The arrival figures and handlers `OfficerScreen` derives for its Arrivals card. */
export type OfficerArrivalsContext = {
  arrivals: { movement: Movement; eta: Instant; booked: boolean }[];
  arrivalsLeft: (at: Instant) => string;
  destinationLabelFor: (movement: Movement) => string;
  firstUpcoming: number;
  hourTicks: Instant[];
  now: Instant;
  isPhone: boolean;
  officerPatientName: (movement: Movement) => string;
  originShortFor: (movement: Movement) => string;
  openJob: (id: string) => void;
  umrnFor: (movement: Movement) => string;
  upcoming: number;
  /** Open jobs with neither a ward ETA nor a booking estimate. */
  noEta: number;
};

export function renderArrivalsCard(ctx: OfficerArrivalsContext) {
  const {
    arrivals,
    arrivalsLeft,
    destinationLabelFor,
    firstUpcoming,
    hourTicks,
    now,
    officerPatientName,
    openJob,
    umrnFor,
    upcoming,
    noEta,
  } = ctx;
  return (
    <Card
      className={styles.arrivalsCard}
      aria-labelledby="ward-officer-arrivals-heading"
      hidden={arrivals.length === 0}
    >
      <CardHead
        id="ward-officer-arrivals-heading"
        title="Arrivals"
        icon={undefined}
        // Polish (9 Nov 2026): an estimate already past is said, so "0 still to come" never sits
        // over a listed arrival.
        // MR-17 (26 Dec 2026): jobs with no ETA are not on the axis, so they are counted here.
        meta={`${upcoming} still to come${noEta > 0 ? `, ${noEta} with no ETA` : ""}${arrivals.length > upcoming ? ` · ${arrivals.length - upcoming} past estimate` : ""}`}
        aside={<span className={styles.headNote}>Ward ETA first, else booking estimate</span>}
      />
      <CardBody>
        {arrivals.length === 0 ? (
          <EmptyState icon={MapPin} title="No open job has a recorded ward ETA." />
        ) : arrivals.length < ARRIVALS_ON_CHART ? (
          <ArrivalRows ctx={ctx} />
        ) : (
          <div className={styles.arrivals}>
            <div className={styles.arrivalsAxis} aria-hidden="true">
              {hourTicks.map((tick) => (
                <span key={tick} className={styles.tick} style={{ left: arrivalsLeft(tick) }}>
                  {formatInstantWithDay(tick, now)}
                </span>
              ))}
              <span className={styles.nowLine} style={{ left: arrivalsLeft(now) }} />
            </div>
            <ul className={styles.arrivalsList}>
              {arrivals.map(({ movement, eta, booked }, index) => {
                // D-221: the one late rule (ward ETA, else the booking estimate, plus the signed grace).
                const isLate = pastWardEta(movement, now);
                return (
                  <li
                    key={movement.id}
                    className={styles.arrivalRow}
                    data-now-before={index === firstUpcoming ? "true" : undefined}
                  >
                    {index === firstUpcoming ? (
                      <span className={styles.arrivalNow} aria-hidden="true">
                        Now {formatInstantWithDay(now, now)}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className={styles.arrivalWho}
                      // axe 4.14: the name says the action, then the row's visible words in order.
                      aria-label={`Open the job: ${formatInstantWithDay(eta, now)}, ${destinationLabelFor(movement)}, ${officerPatientName(movement)} · ${umrnFor(movement)}, ${isLate ? "Late" : booked ? "Booking estimate" : "Ward ETA"}`}
                      onClick={() => openJob(movement.id)}
                    >
                      {/* Spaces keep the words apart for axe; the row is a flex column, where they take no room. */}
                      <b className={styles.arrivalTime}>{formatInstantWithDay(eta, now)}</b>{" "}
                      <StatusGlyph tone={isLate ? "danger" : booked ? "neutral" : "info"} size={9} />
                      <strong>{destinationLabelFor(movement)}</strong>{" "}
                      {/* Audit tidy (13 Dec 2026): the UMRN keeps its full width at 1280 px; the name
                          gives way first (`.arrivalPatient` in officer.module.css). */}
                      <span className={styles.arrivalPatient}>
                        <span className={styles.arrivalName}>{officerPatientName(movement)}</span>{" "}
                        <span className={styles.arrivalUmrn}>· {umrnFor(movement)}</span>
                      </span>{" "}
                      <span className={cx(styles.arrivalKind, isLate && styles.lateText)}>
                        {isLate ? "Late" : booked ? "Booking estimate" : "Ward ETA"}
                      </span>
                    </button>
                    <span className={styles.arrivalTrack}>
                      <span className={styles.arrivalMark} style={{ left: arrivalsLeft(eta) }}>
                        <StatusGlyph tone={isLate ? "danger" : booked ? "neutral" : "info"} size={9} />
                        <b>{formatInstantWithDay(eta, now)}</b>
                        <span className={isLate ? styles.lateText : undefined}>
                          {isLate
                            ? "Late"
                            : booked
                              ? eta < now
                                ? `Booking estimate passed ${splitDuration(now - eta)} ago`
                                : `Booking estimate · ${transportEtaRemainingLabel(eta, now)}`
                              : transportEtaRemainingLabel(eta, now)}
                        </span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
