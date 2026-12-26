import { standingFigures } from "../ward-standing-strip";
import { bedsPendingPreparationToOffer, capacityBreakdown } from "../ward-bed-availability";
import { readyBedsNow } from "../ward-bed-states";
import { leavingTodayLine, morningDischargeCounts } from "../ward/ward-morning-discharges";
import { unitHealthService } from "../ward-service-scope";
import { acceptedReferralsAwaitingPull } from "../ward-accepted-awaiting-pull";
import { openEdJourneys } from "../ward-shared-figures";
import { clockZoneLabel, type ClockZoneLabel, type DueSoonThresholds, formatInstant } from "../ward-clock";
import { HEALTH_SERVICES, type HealthService } from "../ward-model";
import type { WardNetwork } from "../ward-sites";
import type { useWardFlow } from "../ward-flow-provider";

type Flow = ReturnType<typeof useWardFlow>;

export type BedSummaryInput = Pick<
  Flow,
  "units" | "admissions" | "movements" | "referrals" | "bedReleases" | "leaveBeds"
> & {
  now: number;
  thresholds: DueSoonThresholds;
  network: WardNetwork;
  /** The board's clock words (`useClockZoneLabel`, F-113); the demo's "demo time" when not given. */
  zone?: ClockZoneLabel;
};

/** The releases of the wards a message counts, so its discharge line covers the same wards as its beds. */
export function releasesOfUnits(releases: Flow["bedReleases"], units: Flow["units"]) {
  const ids = new Set(units.map((unit) => unit.id));
  return releases.filter((release) => ids.has(release.unitId));
}

/**
 * Tools, Copy bed summary (Tools review item 18, 15 Oct 2026): the plain text situation report a
 * coordinator pastes into the exec on-call email or a Teams message. Every number comes from the
 * same derivations the screens use, so the copy can never disagree with the board. Ready beds always
 * carry their pending count (owner ruling 2026-09-05). Plain text only: no arrows, no symbols.
 *
 * NA3-05 (audit 26 Oct 2026): Ready is `readyBedsNow`, the figure Home, Capacity and the rail print,
 * not the older `capacityBreakdown().availableNow`, which still offered a bed pulled for an incoming
 * patient. The discharge line covers overdue to tomorrow (`releaseBand`), so it says so, and held up
 * is a part of the confirmed and expected releases, never a third bucket beside them. Confirmed
 * keeps a held-up release and says how many (decision 16), as Capacity does.
 */
export function bedSummaryText(input: BedSummaryInput): string {
  const { units, admissions, movements, referrals, bedReleases, leaveBeds, now, thresholds, network } = input;
  const zone = input.zone ?? clockZoneLabel(false);
  // D-115 item 3: a bed named for an open journey or accepted referral is not ready.
  const holds = [...movements, ...referrals];
  const ready = new Map<HealthService, number>(HEALTH_SERVICES.map((service) => [service, 0]));
  let readyTotal = 0;
  let readyNoService = 0;
  let pendingTotal = 0;
  let confirmed = 0;
  let expected = 0;
  let confirmedHeldUp = 0;
  let heldUp = 0;
  for (const unit of units) {
    const capacity = capacityBreakdown(unit, bedReleases, leaveBeds, now);
    const readyHere = readyBedsNow(unit, admissions, bedReleases, holds);
    const service = unitHealthService(unit);
    readyTotal += readyHere;
    if (service) ready.set(service, (ready.get(service) ?? 0) + readyHere);
    else readyNoService += readyHere; // D-7: a ward with no service still counts in the total
    pendingTotal += bedsPendingPreparationToOffer(unit, bedReleases);
    confirmed += capacity.confirmedToday;
    confirmedHeldUp += capacity.confirmedHeldUpToday;
    expected += capacity.expectedToday;
    heldUp += capacity.blockedToday;
  }
  const beds = units.reduce((sum, unit) => sum + unit.beds, 0);
  const waiting = openEdJourneys(movements, now, acceptedReferralsAwaitingPull(referrals, units, movements));
  const flagged = standingFigures(
    {
      movements,
      units,
      admissions,
      bedReleases,
      leaveBeds,
      now,
      chromeRole: "coordinator",
    },
    thresholds,
    network,
  ).filter((figure) => figure.flagged);

  const byService = HEALTH_SERVICES.filter((service) => (ready.get(service) ?? 0) > 0)
    .map((service) => `${service} ${ready.get(service)}`)
    .concat(readyNoService > 0 ? [`no service set ${readyNoService}`] : [])
    .join(", ");
  const waitingByService = HEALTH_SERVICES.filter((service) => (waiting.byService.get(service) ?? 0) > 0)
    .map((service) => `${service} ${waiting.byService.get(service)}`)
    .join(", ");

  return [
    `Mental health bed summary at ${formatInstant(now)} ${zone}`,
    `Ready beds: ${readyTotal} of ${beds}${pendingTotal > 0 ? `, ${pendingTotal} pending preparation` : ""}.`,
    byService ? `Ready by service: ${byService}.` : "Ready by service: none.",
    `Open ED movements: ${waiting.total}${waitingByService ? ` (${waitingByService})` : ""}.`,
    `Waiting in ED: ${waiting.stillInEd}. In transit or recorded departure: ${waiting.inTransit}.`,
    // N-03 (26 Dec 2026): today by itself; the wider count, overdue included, says "by tomorrow".
    leavingTodayLine(morningDischargeCounts(releasesOfUnits(bedReleases, units), now)),
    `Discharges due by tomorrow: ${confirmed} confirmed${confirmedHeldUp > 0 ? ` (${confirmedHeldUp} also held up)` : ""}, ${expected} expected. Of these, ${heldUp} held up.`,
    ...(flagged.length > 0
      ? [`Flagged: ${flagged.map((figure) => `${figure.value} ${figure.label.toLowerCase()}`).join(", ")}.`]
      : ["Flagged: nothing."]),
    "Synthetic prototype data. Not for clinical use.",
  ].join("\n");
}
