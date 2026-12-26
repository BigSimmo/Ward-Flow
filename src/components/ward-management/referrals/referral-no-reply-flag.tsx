"use client";

import { Fragment, type ReactNode } from "react";

import { Badge, StatusGlyph } from "@/components/wf";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { useWardFeatureFlag } from "@/components/ward-management/shell/ward-feature-flag-store";
import { formatInstantWithDay, keepTimesWhole, type Instant } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { teamClosedLine } from "@/components/ward-management/community-team-hours";
import type { Referral } from "@/components/ward-management/ward-model";

import { GENDER_REVIEW_FLAG, referralNeedsGenderReview } from "./referral-board-model";
import { referralFollowUpLine } from "./referral-owner-and-calls-model";
import { noReplyLine, referralNoReplyWaits } from "./referral-no-reply";
import styles from "./referral-opened-line.module.css";
import {
  NOT_OPENED_TAG,
  NOT_OPENED_TAG_MINUTES,
  referralNamedWardCount,
  referralNotOpenedUnitIds,
  referralOpenedReceipts,
} from "./referral-not-opened";

/**
 * The "Stuck: no reply" flag on a waiting referral's row (item 17). A highlight only: it never
 * moves the row, and outside a provider it shows nothing.
 */
function ReferralNoReplyFlag({
  referral,
  now,
  className,
  testId,
}: {
  referral: Referral;
  now: Instant;
  className?: string;
  testId: string;
}) {
  const flow = useOptionalWardFlowSelect("configuration", "units", "dayZero");
  if (!flow) return null;
  const waits = referralNoReplyWaits(referral, now, flow.configuration, flow.units, flow.dayZero);
  const line = noReplyLine(waits);
  // Q26 (clinical sitting 26 Dec 2026): an urgent referral to a closed team is never hidden by the
  // paused clock, so its row says when the team opens.
  const urgent = referral.urgency === 1 || referral.urgency === 2;
  const closed = urgent ? waits.filter((wait) => wait.closedUntil !== undefined) : [];
  if (!line && closed.length === 0) return null;
  return (
    <>
      {line ? (
        <span className={className} data-testid={testId}>
          <StatusGlyph tone="danger" size={8} /> {line}
        </span>
      ) : null}
      {closed.map((wait) => (
        <span key={wait.place} className={className} data-testid={`${testId}-closed`}>
          <StatusGlyph tone="warning" size={8} /> {teamClosedLine(wait.closedUntil!, now, flow.dayZero)}
        </span>
      ))}
    </>
  );
}

/**
 * The "Not opened yet" tag (item 16, D-133): a ward sent this referral has no opened receipt after
 * the signed limit. A prompt only: the row keeps its place. Hidden while the receipts switch is off,
 * since no ward could then be shown as having opened it. Hidden on a ward desk too: it is a prompt
 * for the sender, and its title names every ward the referral went to, which one ward must not see.
 */
export function ReferralNotOpenedTag({
  referral,
  now,
  className,
  testId,
}: {
  referral: Referral;
  now: Instant;
  className?: string;
  testId: string;
}) {
  const flow = useOptionalWardFlowSelect("units");
  const enabled = useWardFeatureFlag("referral-opened-receipts");
  const wardDesk = useEffectiveWardAccess().role === "ward";
  if (!flow || !enabled || wardDesk) return null;
  const unitIds = referralNotOpenedUnitIds(referral, now);
  if (!unitIds.length) return null;
  const wards = unitIds.map((id) => flow.units.find((unit) => unit.id === id)?.name ?? "A ward");
  const why = `Not opened by ${wards.join(", ")} after ${NOT_OPENED_TAG_MINUTES} minutes`;
  return (
    <span className={className} data-testid={testId}>
      <Badge tone="neutral" size="sm" title={why}>
        {NOT_OPENED_TAG}
      </Badge>
      {/* The tooltip is mouse-only, so keyboard and screen reader users get the wards here. */}
      <span className="sr-only">: {why}</span>
    </span>
  );
}

/**
 * Whether the item 111 receipt line can show on this desk. Hidden on a ward desk, which must not see
 * the other wards asked. Known gap (review, 18 Dec 2026): a ward that sent its own referral gets no
 * receipt either; the model names the sending ward only for ward-to-ward transfers.
 */
export function useOpenedLineShown(): boolean {
  const enabled = useWardFeatureFlag("referral-opened-receipts");
  const wardDesk = useEffectiveWardAccess().role === "ward";
  return enabled && !wardDesk;
}

/**
 * Item 111 (Josh, 14 Dec 2026 review): the sender's quiet grey line "Opened by the ward 10:42". With
 * several wards asked, each opened ward is named with its time. No staff name, no count, no button,
 * and it never moves the row. Hidden on a ward desk, which must not see the other wards asked.
 */
export function ReferralOpenedLine({
  referral,
  now,
  className,
  testId,
}: {
  referral: Referral;
  now: Instant;
  className?: string;
  testId: string;
}) {
  const flow = useOptionalWardFlowSelect("units");
  const shown = useOpenedLineShown();
  if (!flow || !shown) return null;
  const receipts = referralOpenedReceipts(referral);
  if (receipts.length === 0) return null;
  // Review fix: each time stays on one line with its words ("10:11 am" never splits).
  const line =
    referralNamedWardCount(referral) === 1 ? (
      <>
        Opened by the ward{" "}
        <span className={styles.time}>{keepTimesWhole(formatInstantWithDay(receipts[0]!.at, now))}</span>
      </>
    ) : (
      <>
        Opened by{" "}
        {receipts.map((receipt, index) => (
          <span key={receipt.unitId}>
            {index > 0 ? ", " : ""}
            {flow.units.find((unit) => unit.id === receipt.unitId)?.name ?? "a ward"}{" "}
            <span className={styles.time}>{keepTimesWhole(formatInstantWithDay(receipt.at, now))}</span>
          </span>
        ))}
      </>
    );
  return (
    <span className={className} data-testid={testId}>
      {line}
    </span>
  );
}

/**
 * A waiting referral's notes, one line: the most important note, then how many others there are.
 * Order: gender needs review, no reply, not opened, who is chasing it, opened by the ward. The others
 * stay in the row for a screen reader and are all in the open referral. It never moves the row.
 */
export function ReferralRowNotes({
  referral,
  now,
  className,
  testIdPrefix,
}: {
  referral: Referral;
  now: Instant;
  className?: string;
  testIdPrefix: string;
}) {
  const flow = useOptionalWardFlowSelect("configuration", "units");
  const receipts = useOpenedLineShown() && flow !== undefined && flow !== null;
  const props = { referral, now };
  const id = (note: string) => `${testIdPrefix}-${note}-${referral.id}`;
  const followUp = referralFollowUpLine(referral, now);
  const notes: { key: string; node: ReactNode }[] = [];
  if (referralNeedsGenderReview(referral))
    notes.push({
      key: "review",
      node: (
        <span data-testid={id("review")}>
          <StatusGlyph tone="warning" size={8} /> {GENDER_REVIEW_FLAG}
        </span>
      ),
    });
  if (flow && noReplyLine(referralNoReplyWaits(referral, now, flow.configuration, flow.units)))
    notes.push({ key: "no-reply", node: <ReferralNoReplyFlag {...props} testId={id("no-reply")} /> });
  if (receipts && referralNotOpenedUnitIds(referral, now).length > 0)
    notes.push({ key: "not-opened", node: <ReferralNotOpenedTag {...props} testId={id("not-opened")} /> });
  if (followUp) notes.push({ key: "follow-up", node: <span data-testid={id("follow-up")}>{followUp}</span> });
  if (receipts && referralOpenedReceipts(referral).length > 0)
    notes.push({ key: "opened", node: <ReferralOpenedLine {...props} testId={id("opened")} /> });
  const [first, ...others] = notes;
  if (!first) return null;
  return (
    <span className={className}>
      {first.node}
      {others.length > 0 ? (
        <>
          <span aria-hidden="true" data-testid={id("more-notes")}>{` · ${others.length} more`}</span>
          <span className="sr-only">
            {others.map((note) => (
              <Fragment key={note.key}>. {note.node}</Fragment>
            ))}
          </span>
        </>
      ) : null}
    </span>
  );
}
