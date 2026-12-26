/**
 * FR-26 (Josh, 26 Dec 2026): one crew on two journeys at overlapping times. A warning, never a block.
 *
 * No crew and no named escort is recorded anywhere (an escort is only a kind: nurse, security, police),
 * so the one recorded thing that ties a journey to a crew is the provider's CAD number for that
 * dispatch. Two journeys clash only when both hold the same provider and CAD number and their recorded
 * times meet. A journey runs from setting off to its recorded ETA. Before it sets off only the ETA is
 * known, so the half hour before that ETA is taken as busy: two bookings on one dispatch due minutes
 * apart are one crew twice. With a time missing nothing is claimed.
 */
import { TYPED_TEXT_NOT_KEPT } from "@/components/ward-management/ward-flow-demo-storage-constants";
import { cadNumberProblem } from "@/components/ward-management/ward-cad-number";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";

/** A journey being checked: a recorded one, or the booking being typed. */
export type CrewJourney = { id: string } & Partial<Pick<Movement, "transport" | "arrivalDetails" | "closure">>;

type Job = NonNullable<Movement["transport"]>;

/** How long before its ETA a journey not yet under way is taken as busy. A screen setting, not a clinical value. */
export const CREW_BUSY_BEFORE_ETA_MINUTES = 30;

/** The dispatch a job names, written one way; undefined when no usable CAD number is recorded. */
function crewKey(job: Pick<Job, "provider" | "cadNumber">): string | undefined {
  const cad = job.cadNumber?.trim();
  if (!cad || cad === TYPED_TEXT_NOT_KEPT || cadNumberProblem(cad) !== undefined) return undefined;
  return `${job.provider}|${cad
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^CAD/, "")}`;
}

/** The recorded stretch of time a journey takes up, or undefined when it is over or no time is recorded. */
function crewSpan(journey: CrewJourney, now: Instant): { from: Instant; to: Instant } | undefined {
  const job = journey.transport;
  if (!job || journey.closure || job.arrivedAt !== undefined || job.cancelledAt !== undefined) return undefined;
  // A diverted journey's ETA was for the ward it is no longer going to.
  const eta = job.diversion ? undefined : (journey.arrivalDetails?.estimatedArrivalAt ?? job.estimatedAt);
  const setOff = job.enRouteAt ?? job.collectedAt;
  if (setOff !== undefined) return { from: setOff, to: Math.max(now, eta ?? now) };
  return eta === undefined ? undefined : { from: eta - CREW_BUSY_BEFORE_ETA_MINUTES, to: eta };
}

/** The first other journey this one's crew is also on at an overlapping recorded time. */
export function crewClashWith<J extends CrewJourney>(
  journey: CrewJourney,
  others: readonly J[],
  now: Instant,
): J | undefined {
  const key = journey.transport && crewKey(journey.transport);
  const span = crewSpan(journey, now);
  if (key === undefined || span === undefined) return undefined;
  return others.find((other) => {
    if (other.id === journey.id || !other.transport || crewKey(other.transport) !== key) return false;
    const theirs = crewSpan(other, now);
    return theirs !== undefined && span.from <= theirs.to && theirs.from <= span.to;
  });
}

/** The warning's words. `who` names the other journey's patient where this desk may see it. */
export function crewClashWords(who?: string): string {
  return `Same CAD number and overlapping time as ${who ? `the journey for ${who}` : "another journey"}. Check the crew is not booked twice.`;
}
