"use client";

import { twoClocksText } from "@/components/ward-management/ward-two-clocks";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, PhoneOutgoing, X } from "lucide-react";

import { Sheet, durMinutes } from "@/components/wf";
import { confirmedByText } from "@/components/ward-management/ward-capacity-confirmer";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { gapUnits } from "@/components/ward-management/ward-own-units";
import { accessPlaceLabel } from "@/components/ward-management/shell/ward-access-labels";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import {
  heldUpBeside,
  isHeldUpToday,
  isLeavingToday,
} from "@/components/ward-management/ward-releases-expected-to-free";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import {
  bedKindBreakdown,
  bedKindGaps,
  bedKindTotals,
  bedsFreeingTodayTotal,
} from "@/components/ward-management/capacity/capacity-derivations";
import { freshBedCounts } from "@/components/ward-management/ward-bed-count-words";
import {
  FREE_THE_RIGHT_BED_NOTE,
  dischargesThatFree,
  freeTheRightBedTitle,
} from "@/components/ward-management/capacity/free-the-right-bed";
import type { BedKindId } from "@/components/ward-management/capacity/capacity-derivations";
import { BED_KIND_LABEL, bedKindOfBed } from "@/components/ward-management/forecast/forecast-by-kind";
import { requestToolsTool } from "@/components/ward-management/tools/ward-tools-open";
import styles from "./next-capacity-glance.module.css";

const CAPACITY_HREF = "/bedchart/capacity";

/**
 * Capacity at a glance (Josh, 8 Nov 2026: "a more phone optimised popup screen like for activity or
 * alerts with a link to open the full capacity page"). The coordinator's Capacity tab opens this
 * sheet first: ready beds against the people waiting, by bed type, with who has waited longest;
 * the beds planned to free today; and the ward to ring. It never pairs a person with a ward: the
 * coordinator does that. Figures come from the same derivations as the Capacity page.
 */
export function NextCapacityGlance({
  open,
  onClose,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  return (
    <Sheet
      id="ward-phone-capacity"
      testId="ward-phone-capacity-sheet"
      open={open}
      onClose={onClose}
      ariaLabel="Capacity at a glance"
      headerHidden
      mobileBreakpoint="phone"
      returnFocusRef={returnFocusRef}
      contentClassName={styles.sheet}
      bodyClassName={styles.body}
      footer={
        <Link
          href={CAPACITY_HREF}
          prefetch={true}
          className={styles.open}
          onClick={onClose}
          data-testid="ward-phone-capacity-open"
        >
          Open full Capacity
          <ArrowUpRight aria-hidden="true" strokeWidth={2} />
        </Link>
      }
      footerClassName={styles.foot}
    >
      {open ? <GlanceBody onClose={onClose} /> : null}
    </Sheet>
  );
}

function GlanceBody({ onClose }: { onClose: () => void }) {
  const {
    movements,
    units: everyUnit,
    admissions,
    bedReleases,
    referrals,
  } = useWardFlowSelect("movements", "units", "admissions", "referrals", "bedReleases");
  const now = useWardFlowClock();
  const patientOf = usePatientOf();
  const canOpen = useCanOpenHref();
  // D-672: a site or service desk's people are set against its own wards, with the network's beside.
  const access = useEffectiveWardAccess();
  const units = useMemo(() => gapUnits(access, everyUnit), [access, everyUnit]);
  const own = units === everyUnit ? null : accessPlaceLabel(access, everyUnit);
  const networkFit = useMemo(
    () =>
      own === null
        ? 0
        : bedKindTotals(bedKindGaps(movements, [...everyUnit], now, admissions, referrals, bedReleases)).bedsThatFit,
    [own, movements, everyUnit, now, admissions, referrals, bedReleases],
  );

  const rows = useMemo(
    () => bedKindGaps(movements, [...units], now, admissions, referrals, bedReleases),
    [movements, units, now, admissions, referrals, bedReleases],
  );
  const totals = bedKindTotals(rows);
  const short = rows.reduce((sum, row) => sum + Math.max(0, -row.gap), 0);
  const freeing = bedsFreeingTodayTotal(bedReleases, now) ?? 0;
  // N-18 (26 Dec 2026): held up people are left out of the figure and said beside it.
  const heldUpToday = heldUpBeside((bedReleases ?? []).filter((release) => isHeldUpToday(release, now)).length);
  const confirm = useMemo(() => freshBedCounts(units, now), [units, now]);

  // Planned discharges today, grouped by the hour they are expected: the wards and bed types freeing.
  const timeline = useMemo(() => {
    const byHour = new Map<number, { n: number; wards: Set<string>; kinds: Set<string> }>();
    for (const release of bedReleases ?? []) {
      if (!isLeavingToday(release, now)) continue;
      const unit = units.find((item) => item.id === release.unitId);
      if (!unit) continue;
      const hour = Math.floor(release.expectedAt / 60) * 60;
      const slot = byHour.get(hour) ?? { n: 0, wards: new Set<string>(), kinds: new Set<string>() };
      slot.n += 1;
      slot.wards.add(unit.name);
      slot.kinds.add(
        BED_KIND_LABEL[
          bedKindOfBed(
            unit,
            admissions.find((admission) => admission.id === release.admissionId),
          )
        ],
      );
      byHour.set(hour, slot);
    }
    return [...byHour.entries()].sort(([a], [b]) => a - b);
  }, [bedReleases, units, admissions, now]);

  const quiet = rows.filter((row) => row.waiting === 0);
  const placing = rows.filter((row) => row.waiting > 0);
  const chase = confirm.outOfDate[0];
  // Free the right bed (Josh, 8 Nov 2026): a short bed type opens today's discharges that free one.
  const [plan, setPlan] = useState<BedKindId | null>(null);
  // The control that was tapped leaves the page as the view swaps, so focus moves on with it: into
  // the planned-discharges heading, and back to that bed type's link on Capacity.
  const planTitleRef = useRef<HTMLHeadingElement>(null);
  const lastPlanRef = useRef<BedKindId | null>(null);
  const mainTitleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = lastPlanRef.current;
    lastPlanRef.current = plan;
    if (plan) planTitleRef.current?.focus();
    else if (previous) {
      // The link may be gone (the shortage cleared meanwhile): the Capacity heading takes focus instead.
      const link = document.querySelector<HTMLElement>(`[data-testid="ward-phone-capacity-plan-${previous}"]`);
      (link ?? mainTitleRef.current)?.focus();
    }
  }, [plan]);
  const freeingFor = (kind: BedKindId) => dischargesThatFree(kind, bedReleases, units, admissions, now);

  if (plan) {
    const rowsForPlan = freeingFor(plan);
    return (
      <div className={styles.plan} data-testid="ward-phone-capacity-plan">
        <div className={styles.planTop}>
          <button type="button" className={styles.back} onClick={() => setPlan(null)}>
            <ChevronLeft aria-hidden="true" strokeWidth={2} />
            Capacity
          </button>
          <button type="button" className={styles.closeLight} onClick={onClose} aria-label="Close">
            <X aria-hidden="true" strokeWidth={2} />
          </button>
        </div>
        <h2 className={styles.planTitle} ref={planTitleRef} tabIndex={-1}>
          {freeTheRightBedTitle(BED_KIND_LABEL[plan])}
        </h2>
        <div className={styles.card}>
          {rowsForPlan.length === 0 ? (
            <p className={styles.empty}>None planned for the rest of today.</p>
          ) : (
            <ul className={styles.planList}>
              {rowsForPlan.map((row) => (
                <li key={row.releaseId} className={styles.planRow}>
                  <span className={styles.time}>{formatInstantWithDay(row.expectedAt, now)}</span>
                  <span className={styles.where}>
                    <b>{row.unit.name}</b>
                    <span>
                      {row.heldUp ? (
                        <>
                          <span className={styles.dot} aria-hidden="true" /> Held up: {row.heldUp}
                        </>
                      ) : row.waitingOn ? (
                        row.waitingOn
                      ) : row.confirmed ? (
                        "Confirmed by the ward"
                      ) : (
                        "Expected, nothing outstanding"
                      )}
                    </span>
                    <span>
                      Reported <span className={styles.mono}>{formatInstantWithDay(row.reportedAt, now)}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    className={styles.call}
                    aria-label={`Call and log, ${row.unit.name}`}
                    onClick={(event) => {
                      onClose();
                      requestToolsTool("call-log", event.currentTarget);
                    }}
                  >
                    <PhoneOutgoing aria-hidden="true" strokeWidth={2} />
                    Call
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className={styles.planNote}>{FREE_THE_RIGHT_BED_NOTE}</p>
      </div>
    );
  }

  return (
    <>
      <header className={styles.hero}>
        <div className={styles.heroTop}>
          <span className={styles.eyebrow}>
            <span className={styles.live} aria-hidden="true" />
            Capacity · {own === null ? "network-wide" : `${own}, ${networkFit} ready network-wide`}
          </span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <X aria-hidden="true" strokeWidth={2} />
          </button>
        </div>
        <h2 className={styles.title} ref={mainTitleRef} tabIndex={-1}>
          <span className={styles.mono}>{totals.bedsThatFit}</span> beds ready{" "}
          <small>
            for <span className={styles.mono}>{totals.waiting}</span> waiting
          </small>
        </h2>
        <dl className={styles.stats}>
          <div>
            <dt>freeing today</dt>
            <dd>
              +{freeing}
              {heldUpToday ? <small> {heldUpToday}</small> : null}
            </dd>
          </div>
          <div data-tone={short > 0 ? "warning" : undefined}>
            <dt>short now</dt>
            <dd>{short}</dd>
          </div>
          <div data-tone={confirm.outOfDate.length > 0 ? "warning" : undefined}>
            <dt>to confirm</dt>
            <dd>{confirm.outOfDate.length}</dd>
          </div>
        </dl>
      </header>

      <section className={styles.section} aria-labelledby="glance-place">
        <h3 className={styles.label} id="glance-place">
          Place someone now <i>longest wait first</i>
        </h3>
        <div className={styles.card}>
          {placing.length === 0 ? (
            <p className={styles.empty}>Nobody is waiting for a bed.</p>
          ) : (
            placing.map((row) => {
              const next = bedKindBreakdown(row.id, movements, [...units], admissions, referrals, bedReleases)
                .waiting[0];
              const who = next ? patientOf(next) : undefined;
              const href = who?.patient ? patientHref(who.patient.id) : null;
              const fill = Math.round((Math.min(row.bedsThatFit, row.waiting) / row.waiting) * 100);
              const planCount = row.gap < 0 ? freeingFor(row.id).filter((each) => !each.heldUp).length : 0;
              return (
                <div key={row.id} className={styles.kind}>
                  <div className={styles.kindText}>
                    <div className={styles.kindHead}>
                      <b>{BED_KIND_LABEL[row.id]}</b>
                      <span>
                        <em className={styles.mono}>{row.bedsThatFit}</em> ready ·{" "}
                        <span className={styles.mono}>{row.waiting}</span> waiting
                      </span>
                    </div>
                    <span className={styles.meter} aria-hidden="true">
                      <span style={{ width: `${fill}%` }} data-short={row.gap < 0 || undefined} />
                    </span>
                    {next && who ? (
                      <span className={styles.next}>
                        Next <b>{who.formalName}</b> ·{" "}
                        {/* Item 2c (D-296): no recorded ED arrival says so, without "waiting". */}
                        <span className={styles.mono}>{twoClocksText(next, now, durMinutes)}</span>
                      </span>
                    ) : null}
                    {planCount > 0 ? (
                      <button
                        type="button"
                        className={styles.planLink}
                        onClick={() => setPlan(row.id)}
                        data-testid={`ward-phone-capacity-plan-${row.id}`}
                      >
                        {planCount} planned {planCount === 1 ? "discharge" : "discharges"} could free one
                        <ChevronRight aria-hidden="true" strokeWidth={2} />
                      </button>
                    ) : null}
                  </div>
                  {href && canOpen(href) && who ? (
                    <Link
                      href={href}
                      className={styles.go}
                      onClick={onClose}
                      aria-label={`Open ${who.formalName}, next for a ${BED_KIND_LABEL[row.id].toLowerCase()} bed`}
                    >
                      <ChevronRight aria-hidden="true" strokeWidth={2} />
                    </Link>
                  ) : null}
                </div>
              );
            })
          )}
          {quiet.length > 0 ? (
            <p className={styles.footNote}>
              {quiet.map((row) => `${BED_KIND_LABEL[row.id]} · ${row.bedsThatFit} ready`).join(", ")}, nobody waiting
            </p>
          ) : null}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="glance-freeing">
        <h3 className={styles.label} id="glance-freeing">
          Freeing up today <i>planned discharges</i>
        </h3>
        <div className={styles.card}>
          {timeline.length === 0 ? (
            <p className={styles.empty}>No discharges planned for the rest of today.</p>
          ) : (
            <ol className={styles.timeline}>
              {timeline.map(([hour, slot]) => (
                <li key={hour}>
                  <span className={styles.time}>{formatInstantWithDay(hour, now)}</span>
                  <span className={styles.rail} aria-hidden="true" />
                  <span className={styles.where}>
                    <b>{[...slot.wards].join(", ")}</b>
                    <span>{[...slot.kinds].join(", ")}</span>
                  </span>
                  <span className={styles.plus}>
                    +{slot.n}
                    <span className={styles.srOnly}> {slot.n === 1 ? "bed" : "beds"}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      {chase ? (
        <section className={`${styles.card} ${styles.chase}`} aria-label="Ward to ring">
          <span className={styles.chaseText}>
            <b>
              <span className={styles.dot} aria-hidden="true" />
              {chase.name}
            </b>
            {Number.isFinite(chase.allocatable.confirmedAt) ? (
              <>
                Last confirmed{" "}
                <span className={styles.mono}>{formatInstantWithDay(chase.allocatable.confirmedAt, now)}</span>
                {confirmedByText(chase)}
              </>
            ) : (
              "Never confirmed"
            )}
            {confirm.outOfDate.length > 1 ? ` · ${confirm.outOfDate.length - 1} more` : ""}
          </span>
          <button
            type="button"
            className={styles.call}
            onClick={(event) => {
              onClose();
              requestToolsTool("call-log", event.currentTarget);
            }}
          >
            <PhoneOutgoing aria-hidden="true" strokeWidth={2} />
            Call and log
          </button>
        </section>
      ) : null}
    </>
  );
}
