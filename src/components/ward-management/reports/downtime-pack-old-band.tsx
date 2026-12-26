"use client";

import { Fragment, useState } from "react";

import { HeroAct, foldHidden, foldLimit } from "@/components/wf";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

import styles from "./downtime-pack-outage.module.css";
import { PACK_OLD_AFTER_MINUTES, oldPackCounts, wardsWithOldPack } from "../ward-downtime-pack-prints";

/** Old packs the band shows before "Show more". */
const OLD_PACKS_FIRST = 6;

// Moved to the print records module (D-339 item 6) so the offline notice reads it without this band.
export { lastPrintedByRole } from "../ward-downtime-pack-prints";

/**
 * OUTAGE PACKS OLDER THAN 24 HOURS (Batch 4 item 24, Josh approved the drawing 11 Nov 2026, D-142).
 * The coordinator's notice on the downtime pack screen: the wards that have never printed or saved a
 * pack, then those whose last one is older than `PACK_OLD_AFTER_MINUTES`, with that time. The list lives here only;
 * Home's Checking line points to it. Nothing is drawn when no pack is old.
 *
 * Root-cause fix 3.3 (Josh, 13 Nov 2026): "never printed" and "over 24 h old" are counted apart. It
 * covers every ward in the network (Home counts the chosen service's wards when one is chosen).
 */
export function DowntimeOldPacksBand({ now }: { now: Instant }) {
  const [open, setOpen] = useState(false);
  const read = useOptionalWardFlowSelect("units", "downtimePackPrints");
  const units = read?.units ?? [];
  const old = wardsWithOldPack(
    read?.downtimePackPrints,
    units.map((unit) => unit.id),
    now,
  );
  if (old.length === 0) return null;
  const shown = open ? old.length : foldLimit(old.length, OLD_PACKS_FIRST);
  const hidden = foldHidden(old.length, OLD_PACKS_FIRST);
  const listed = old.slice(0, shown);
  const counts = oldPackCounts(old);
  const hours = Math.round(PACK_OLD_AFTER_MINUTES / 60);
  const groups = [
    {
      id: "never",
      title: `${counts.neverPrinted} ${counts.neverPrinted === 1 ? "ward has" : "wards have"} never printed a pack`,
      count: counts.neverPrinted,
      wards: listed.filter((ward) => ward.lastPrintedAt === null),
    },
    {
      id: "old",
      title: `${counts.overAge} ${counts.overAge === 1 ? "ward has a pack" : "wards have packs"} over ${hours} h old`,
      count: counts.overAge,
      wards: listed.filter((ward) => ward.lastPrintedAt !== null),
    },
  ].filter((group) => group.count > 0);
  // Screen only: the printed pack is the board, not this list.
  return (
    <div data-print-hide>
      <HeroAct
        tone="warning"
        testId="ward-downtime-old-packs"
        title={groups.map((group) => (
          <span key={group.id} className={styles.oldGroup}>
            <span className={styles.oldTitle}>{group.title}</span>
            {group.wards.length > 0 ? (
              <span className={styles.oldWards}>
                {group.wards.map((ward, index) => (
                  <Fragment key={ward.unitId}>
                    {index > 0 ? " · " : null}
                    <span data-testid={`ward-downtime-old-pack-${ward.unitId}`}>
                      {units.find((unit) => unit.id === ward.unitId)?.name ?? ward.unitId}
                      {ward.lastPrintedAt === null ? null : ` ${formatInstantWithDay(ward.lastPrintedAt, now)}`}
                    </span>
                  </Fragment>
                ))}
              </span>
            ) : null}
          </span>
        ))}
        action={
          hidden > 0
            ? {
                label: open ? "Show fewer" : `Show ${hidden} more`,
                onClick: () => setOpen((was) => !was),
                secondary: true,
                testId: "ward-downtime-old-packs-more",
              }
            : undefined
        }
      />
    </div>
  );
}
