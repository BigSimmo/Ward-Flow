"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";

import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { useWardAccessSnapshot } from "@/components/ward-management/shell/ward-access-store";
import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { Badge, Button, Card, SrOnly } from "@/components/wf";
import { SinceLastLookSheet } from "@/components/ward-management/since-last-look-pill";

import {
  SINCE_BANNER_MAX_PARTS,
  sinceBannerCounts,
  sinceBannerCountsNote,
  sinceBannerLeadParts,
  sinceBannerText,
} from "./home-since-text";
import styles from "./home-pinned.module.css";
import type { ChangesSinceLastLook } from "./since-last-look";
import { sinceLastLookCount, useSinceLastLook } from "./since-last-look-panel";

const ACTIVITY_HREF = "/bedchart/activity";

/**
 * Home's "What changed since my last shift" line (feature 40, 9 Nov 2026), first in Home's work
 * column. It reads Home's own explicit review (`useSinceLastLook` with `explicit`, the same stored
 * picture the Activity panel reviews), so leaving Home never marks anything seen. Review captures
 * the changes, then marks them seen; anything that arrives while the sheet is open stays new.
 * Before any review this session it counts from the start of the shift, and says so.
 * Hidden when nothing is new. Loaded lazily (`home-since-banner-lazy.tsx`), so it stays off Home's first load.
 *
 * Wave 4 (D-191, notes item 7): `inline` draws it as one quiet line at the top of the Needs you
 * card ("Since 07:00 · 2 escalations · … Review"), so Needs you is one card, not two.
 */
export function HomeSinceBanner({
  now,
  inline = false,
  statewide = false,
}: {
  now: Instant;
  inline?: boolean;
  /** DA-038: a service is chosen on Home and this line still counts every service. */
  statewide?: boolean;
}) {
  const { scenario, referrals, movements, units, bedReleases, admissions, worldGeneration } = useWardFlowSelect(
    "scenario",
    "referrals",
    "movements",
    "units",
    "bedReleases",
    "admissions",
    "worldGeneration",
  );
  const world = useMemo(
    () => ({ scenario, referrals, movements, units, bedReleases, admissions, worldGeneration }),
    [scenario, referrals, movements, units, bedReleases, admissions, worldGeneration],
  );
  const networkWide = useServiceScope() !== null;
  const canOpen = useCanOpenHref();
  const { changes, markSeen } = useSinceLastLook(world, now, { explicit: true });
  // A coordinator previewing another desk saves no review, so the sheet does not claim one.
  const preview = useWardAccessSnapshot().previewOf !== null;
  const [review, setReview] = useState<ChangesSinceLastLook | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const returnFocusTarget = useCallback(() => trigger.current ?? slot.current, []);
  const open = review !== null;
  // While the sheet is open the line keeps the captured words, so the button the sheet returns to stays put.
  const shown = open ? review : changes;
  const sinceLabel = formatInstantWithDay(shown.since, now);
  const text = sinceLastLookCount(shown) > 0 ? sinceBannerText(shown, sinceLabel) : undefined;
  const counts = text ? sinceBannerCounts(shown) : [];
  const named = counts.slice(0, SINCE_BANNER_MAX_PARTS);
  const lead = sinceBannerLeadParts(shown, sinceLabel);

  return (
    // With nothing new the slot leaves the column's flow but stays focusable, so focus has a place
    // to land when a review empties it.
    <div
      ref={slot}
      tabIndex={-1}
      className={styles.bannerSlot}
      data-empty={text ? undefined : "true"}
      data-testid="home-since-banner-slot"
    >
      {text ? (
        <Card
          as="div"
          className={inline ? `${styles.banner} ${styles.bannerInline}` : styles.banner}
          data-testid="home-since-banner"
        >
          {/* V1-15 (D-436): a clock says "since", where the blue dash read as "none". */}
          <Clock size={12} strokeWidth={2} aria-hidden="true" className={styles.bannerGlyph} />
          {/* One line: the lead, then as many counts as the line's width holds (a container query
              hides the 2nd and 3rd on narrow lines) and "+N" for the rest. Screen readers get the
              whole sentence instead. */}
          <p className={styles.bannerText}>
            <SrOnly>{text}</SrOnly>
            <span className={styles.bannerLine} aria-hidden="true" data-testid="home-since-line">
              <span className={styles.bannerLead}>
                {lead.lead.startsWith("Since ") ? (
                  <>
                    Since <span className={styles.bannerFigure}>{lead.lead.slice("Since ".length)}</span>
                  </>
                ) : (
                  lead.lead
                )}
                {lead.day ? lead.day : null}
              </span>
              {named.map((entry, index) => (
                <span key={entry.label} className={styles.bannerPart} data-rank={index + 1}>
                  <span className={styles.bannerCount}>{entry.count}</span>
                  <span className={styles.bannerLabel}>{entry.label}</span>
                </span>
              ))}
              {named.map((entry, index) => {
                const rest = counts.length - (index + 1);
                return rest > 0 ? (
                  <span key={`more-${entry.label}`} className={styles.bannerMore} data-shown={index + 1}>
                    <span className={styles.bannerFigure}>+{rest}</span> more
                  </span>
                ) : null;
              })}
            </span>
            {/* D-680: says what is counted; the rest is in Activity. D-674: the review marks every
                service's changes seen, so the line stays whole and says "network-wide" instead. */}
            <span className={styles.bannerNote} data-testid="home-since-counts-note">
              {networkWide ? "Network-wide. " : null}
              {sinceBannerCountsNote(shown)}{" "}
              {canOpen(ACTIVITY_HREF) ? (
                <Link href={ACTIVITY_HREF} className={styles.bannerLink}>
                  All in Activity
                </Link>
              ) : null}
            </span>
          </p>
          {statewide ? <Badge size="sm">Statewide</Badge> : null}
          <Button
            ref={trigger}
            className={styles.bannerAction}
            variant={inline ? "ghost" : "sec"}
            size="sm"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => {
              if (open) return;
              // Capture before acknowledgement, as the Ward pill does: updates after this press stay new.
              setReview(changes);
              markSeen();
            }}
            data-testid="home-since-review"
          >
            See what changed
          </Button>
        </Card>
      ) : null}
      {/* Audit two #36 (O23): the one shared sheet, titled "Since HH:MM" as on Ward, ED and Handover. */}
      <SinceLastLookSheet
        open={open}
        onClose={() => setReview(null)}
        changes={open ? review : undefined}
        since={review?.since ?? changes.since}
        now={now}
        note={[review?.basis === "shift" ? "From the previous shift's start" : null, preview ? null : "Now marked seen"]
          .filter(Boolean)
          .join(" · ")}
        bodyTabIndex={0}
        bodyLabel="Changes since your last review"
        resolveReturnFocusTarget={returnFocusTarget}
      />
    </div>
  );
}
