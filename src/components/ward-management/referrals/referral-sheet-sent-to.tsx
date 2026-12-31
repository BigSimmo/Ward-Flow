"use client";

// RQ9 (Josh, 3 Nov 2026): the Referral sheet's "Sent to" tab. One line per place the referral was
// sent, with that place's own answer and when it gave it. Shown only to the coordinator and the
// desk that sent the referral (`referralSentToVisible`). Read from the record; nothing inferred.

import { WARD_RANG_LABEL, withWardRang } from "@/components/ward-management/ward-rang";
import { formatInstantWithDay, keepTimesWhole, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral, ReferralAddressing, Unit } from "@/components/ward-management/ward-model";
import {
  COORDINATOR_TO_PLACE,
  referralAddressingStateLabel,
  referralDestinationLabel,
} from "@/components/ward-management/ward-referrals";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { Badge, type WfTone } from "@/components/wf";

import { declineReasonWords, REASON_NOT_SHOWN } from "./referral-board-parts";
import { destinationWords } from "./referral-ward-names";
import s from "./referral-sheet-tabs.module.css";
import { isCommunitySenderCopy } from "@/components/ward-management/ward-referral-visibility";

/** The place's own name: the ward, the ED or the community team, as the record names it. */
function placeName(addressing: ReferralAddressing, units: readonly Unit[]): string {
  const destination = addressing.destination;
  if (destination.kind === "emergency_department") {
    const ed = edById(destination.edId);
    return edShortName(ed) || ed?.name || "Emergency department not recorded";
  }
  if (destination.kind === "community_team") return destination.teamName.trim() || "Team not recorded";
  // Item 28 (D-305): the referrer found no ward, so the bed coordinator places it.
  if (!destination.unitId) return destination.coordinatorToPlace ? COORDINATOR_TO_PLACE : "Any ward";
  return destinationWords(destination, units);
}

/** What kind of place, and what it was asked for. */
function placeKind(addressing: ReferralAddressing): string {
  const label = referralDestinationLabel(addressing.destination);
  // Item 28 (D-305): under "Bed coordinator to place", the word the list and the check step use.
  if (addressing.destination.kind === "psychiatric_ward" && addressing.destination.coordinatorToPlace)
    return "Ward bed";
  return addressing.destination.kind === "psychiatric_ward" ? "Psychiatric ward" : label;
}

function answer(
  addressing: ReferralAddressing,
  units: readonly Unit[],
  hidden: boolean,
): { word: string; tone: WfTone; note?: string } {
  if (addressing.withdrawnAt !== undefined)
    return { word: "Withdrawn", tone: "closed", note: "Taken back by the referrer." };
  switch (addressing.state) {
    case "accepted": {
      const unit = addressing.acceptedUnitId
        ? units.find((candidate) => candidate.id === addressing.acceptedUnitId)
        : undefined;
      const bed = addressing.heldBedNumber !== undefined ? `Bed ${addressing.heldBedNumber}` : undefined;
      const note = [
        unit && addressing.destination.kind === "psychiatric_ward" ? unit.name : undefined,
        bed,
        addressing.wardRang && WARD_RANG_LABEL,
      ]
        .filter(Boolean)
        .join(", ");
      return { word: "Accepted", tone: "success", ...(note ? { note } : {}) };
    }
    case "declined":
      return {
        word: "Declined",
        tone: "danger",
        note: withWardRang(
          hidden && !addressing.declineReason
            ? `${REASON_NOT_SHOWN}.`
            : `Reason: ${declineReasonWords(addressing.declineReason)}.`,
          addressing.wardRang,
        ),
      };
    case "cancelled":
      if (addressing.closedByEd !== undefined)
        return {
          word: "Closed",
          tone: "closed",
          note: referralAddressingStateLabel(addressing).replace(/^Closed\. /u, ""),
        };
      return { word: "Cancelled", tone: "closed", note: "Accepted somewhere else." };
    case "queued":
      return addressing.waitlistedAt !== undefined
        ? { word: "Waitlisted", tone: "info" }
        : { word: "Asked", tone: "warning", note: "No answer yet." };
  }
}

function whenLine(addressing: ReferralAddressing, referral: Referral, now: Instant): string {
  const parts = [`Asked ${formatInstantWithDay(addressing.referredAt ?? referral.raisedAt, now)}`];
  if (addressing.waitlistedAt !== undefined && addressing.state === "queued")
    parts.push(`waitlisted ${formatInstantWithDay(addressing.waitlistedAt, now)}`);
  if (addressing.withdrawnAt !== undefined)
    parts.push(`withdrawn ${formatInstantWithDay(addressing.withdrawnAt, now)}`);
  else if (addressing.decidedAt !== undefined)
    parts.push(
      `${addressing.state === "cancelled" ? "closed" : "answered"} ${formatInstantWithDay(addressing.decidedAt, now)}`,
    );
  return parts.join(" · ");
}

export function ReferralSentTo({ referral, units, now }: { referral: Referral; units: readonly Unit[]; now: Instant }) {
  const lines = referral.destinations;
  return (
    <div className={s.sent} data-testid="ward-referral-sent-to">
      <p className={s.sentLead}>
        Where this referral went and what each place answered. Only the coordinator and the desk that sent it see this.
      </p>
      {lines.length === 0 ? (
        <p className={s.sentEmpty}>No destinations recorded.</p>
      ) : (
        <ul className={s.sentList} aria-label="Sent to">
          {lines.map((addressing, index) => {
            const result = answer(addressing, units, isCommunitySenderCopy(referral));
            const key = `${addressing.destination.kind}-${index}`;
            return (
              <li key={key} className={s.sentRow}>
                <div className={s.sentPlace}>
                  <b>{placeName(addressing, units)}</b>
                  <span>{placeKind(addressing)}</span>
                  {/* Item 111: the ward's own first opening, beside that ward. Quiet grey, no name. */}
                  {addressing.openedAt !== undefined ? (
                    <span className={s.sentOpened} data-testid={`ward-referral-sent-to-opened-${index}`}>
                      Opened {keepTimesWhole(formatInstantWithDay(addressing.openedAt, now))}
                    </span>
                  ) : null}
                </div>
                <Badge tone={result.tone} size="sm">
                  {result.word}
                </Badge>
                <div className={s.sentDetail}>
                  {result.note ? <span>{result.note}</span> : null}
                  <span className={s.sentWhen}>{whenLine(addressing, referral, now)}</span>
                  {addressing.addedBy ? <span>Added after sending.</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
