/**
 * THE STUCK ROWS (clinical sitting 26 Dec 2026, Q19). A person can be stuck with nobody told: no ward
 * asked, no crew accepted, or no arrival time. Each is one amber row on the shared task list. None is
 * ever act now, so none sends a phone alert.
 */
import { Ambulance, BedSingle } from "lucide-react";

import { edJourneyState, openWardReferralFor } from "@/components/ward-management/ed/ed-bed-search-step";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { transportDelay } from "@/components/ward-management/transport/transport-delay";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { isOpen, noReadyBedFor, type InboxItem } from "@/components/ward-management/ward-derivations";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { PARALLEL_REFERRAL_CAP } from "@/components/ward-management/ward-model";
import { awaitsArrivalTime, searchWait } from "@/components/ward-management/ward-stuck-facts";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { isPastLimit } from "@/components/ward-management/ward-timed-rule";

/** The person's every ask was declined and no other ward has been asked. */
export const EVERY_WARD_DECLINED = "Every ward asked declined";

type StuckSource = Pick<WardFlowState, "movements" | "units"> & {
  referrals?: readonly WardFlowState["referrals"][number][];
  patients?: readonly WardFlowState["patients"][number][];
  stuckHandoverMinutes?: number;
};

/** A person with no live request to any ward, though a ward that suits them has a ready bed. */
function searchStuckItems(source: StuckSource, now: Instant): InboxItem[] {
  const referrals = source.referrals ?? [];
  const personOf = (subject: Parameters<typeof resolveSubjectPatient>[0]) =>
    resolveSubjectPatient(subject, source).patient?.id;
  const accepted = new Set<string>(
    acceptedReferralsAwaitingPull(referrals, source.units, source.movements).flatMap((entry) => [
      ...(entry.movementId ? [entry.movementId] : []),
      ...[personOf(entry.referral)].filter((id) => id !== undefined),
    ]),
  );
  return source.movements.flatMap((movement): InboxItem[] => {
    if (!isOpen(movement) || accepted.has(movement.id)) return [];
    const person = personOf(movement);
    if (person !== undefined && accepted.has(person)) return [];
    const journey = edJourneyState(movement, openWardReferralFor(person, referrals) !== undefined);
    if (journey !== "not_asked" && journey !== "declined") return [];
    // At the refusal cap the "Multiple destinations declined" row already says it.
    if (refusalDeclines(movement).length >= PARALLEL_REFERRAL_CAP) return [];
    // With no ready bed anywhere the person is on the "All wards full" or "No eligible bed" row instead.
    if (noReadyBedFor(movement, source.units, now)) return [];
    const declined = journey === "declined";
    return [
      {
        id: `${INBOX_CATEGORIES.no_ward_asked.idPrefix}${movement.id}`,
        kind: INBOX_CATEGORIES.no_ward_asked.kind,
        tone: "warning",
        icon: BedSingle,
        title: declined ? EVERY_WARD_DECLINED : "No ward asked yet",
        detail: declined
          ? `${movement.id} · no other ward has been asked`
          : `${movement.id} · a ward that suits has a ready bed`,
        owner: "Bed coordinator",
        movementId: movement.id,
        ...searchWait(movement),
      },
    ];
  });
}

/** Booked and no crew has taken it, or a crew has it, has not left and nobody recorded an arrival time. */
function transportStuckItems(source: StuckSource, now: Instant): InboxItem[] {
  return source.movements.flatMap((movement): InboxItem[] => {
    const job = movement.transport;
    if (!isOpen(movement) || !job) return [];
    if (transportDelay(movement, now) === "not_accepted" && job.bookedAt !== undefined)
      return [
        {
          id: `${INBOX_CATEGORIES.no_crew_accepted.idPrefix}${movement.id}`,
          kind: INBOX_CATEGORIES.no_crew_accepted.kind,
          tone: "warning",
          icon: Ambulance,
          title: "No crew accepted",
          detail: `${movement.id} · booked ${formatInstantWithDay(job.bookedAt, now)}, not accepted after ${splitDuration(now - job.bookedAt)}`,
          owner: "Sending team",
          movementId: movement.id,
          ...searchWait(movement),
          since: job.bookedAt,
        },
      ];
    if (!awaitsArrivalTime(movement)) return [];
    const acceptedAt = job.acceptedAt!;
    const waited = now - acceptedAt;
    const late = source.stuckHandoverMinutes !== undefined && isPastLimit(waited, source.stuckHandoverMinutes);
    return [
      {
        id: `${INBOX_CATEGORIES.no_arrival_time.idPrefix}${movement.id}`,
        kind: INBOX_CATEGORIES.no_arrival_time.kind,
        tone: "warning",
        icon: Ambulance,
        title: "No arrival time",
        detail: late
          ? `${movement.id} · handover waiting too long: accepted ${formatInstantWithDay(acceptedAt, now)}, not left after ${splitDuration(waited)}. Target ${splitDuration(source.stuckHandoverMinutes!)}`
          : `${movement.id} · accepted ${formatInstantWithDay(acceptedAt, now)}, not left yet`,
        owner: "Transport officer",
        movementId: movement.id,
        ...searchWait(movement),
        since: acceptedAt,
      },
    ];
  });
}

export function stuckRowItems(source: StuckSource, now: Instant): InboxItem[] {
  return [...searchStuckItems(source, now), ...transportStuckItems(source, now)];
}
