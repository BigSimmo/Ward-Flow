import { mapClinicToServiceAndHospital, type HealthServiceCode } from "../tools/ward-catchment-mapping";
import { catchmentRoutingDestinations, lookupCatchment, type CatchmentDocumentId } from "../ward-catchment";
import type { HealthService } from "../ward-model-vocabulary";
import type { HomeRegion } from "../ward-model-referral-parts";

/**
 * RF1 (Current Issues, Josh 3 Nov 2026): a smart catchment from the address on the record.
 *
 * Q223 still holds: a team is never inferred silently from an address. This only SUGGESTS the
 * service area and home region that go with the suburb and the community team it already points to,
 * and the referrer accepts the whole catchment with one tap ("Use this catchment"). The sources are
 * the catchment documents the suburb was found in and the unverified prototype clinic mapping in
 * `tools/ward-catchment-mapping.ts`, so the card says "Suggested" until a person presses the button.
 * Anything the sources cannot say is left blank for the referrer, never guessed.
 *
 * D-436 item 8 (V3-13, Josh 13 Dec 2026): once the address is known, a new referral collapses the
 * catchment to one confirmed line with Change. `catchmentFromAddress` says when that applies.
 */
export type CatchmentSuggestion = {
  readonly team: string;
  readonly service?: HealthService;
  readonly region?: HomeRegion;
};

const SERVICE_BY_CODE: Record<HealthServiceCode, HealthService> = {
  NMHS: "North Metro",
  EMHS: "East Metro",
  SMHS: "South Metro",
  WACHS: "WACHS",
};

/** What a catchment document says by being the one that lists the suburb. */
const DOCUMENT_FACTS: Partial<Record<CatchmentDocumentId, { service?: HealthService; metro: boolean }>> = {
  S2023: { service: "South Metro", metro: true },
  SRPBG: { service: "East Metro", metro: true },
  SMETRO: { metro: true },
  SWACHS: { service: "WACHS", metro: false },
};

/** The mapping's own catch-all for an unrecognised clinic, which is not a real answer. */
const MAPPING_FALLBACK_HOSPITAL = "Regional Health Campus (WACHS)";

function serviceFromTeam(team: string): HealthService | undefined {
  const mapping = mapClinicToServiceAndHospital(team);
  if (mapping.hospital === MAPPING_FALLBACK_HOSPITAL) return undefined;
  return SERVICE_BY_CODE[mapping.code];
}

/** The facts the catchment documents that list the suburb give. */
function documentFactsFor(suburb: string) {
  const lookup = suburb.trim() ? lookupCatchment(suburb) : null;
  const documents =
    lookup && "answers" in lookup ? [...new Set(lookup.answers.map((answer) => answer.document.id))] : [];
  return documents.map((id) => DOCUMENT_FACTS[id]).filter((fact) => fact !== undefined);
}

/** The service area and region that go with a suburb and its community team, when the sources say. */
export function catchmentForSuburb(suburb: string, team: string): CatchmentSuggestion | null {
  const trimmedTeam = team.trim();
  if (!trimmedTeam) return null;
  const facts = documentFactsFor(suburb);
  const documentServices = [...new Set(facts.map((fact) => fact.service).filter((s) => s !== undefined))];
  // Two documents naming two different services is a disagreement, so neither is suggested.
  const service = documentServices.length === 1 ? documentServices[0] : serviceFromTeam(trimmedTeam);
  const metro =
    facts.some((fact) => fact.metro) || (service !== undefined && service !== "WACHS" && service !== "Private");
  // A country team spans several regions, so its region is left for the referrer to choose.
  const region: HomeRegion | undefined = metro && service !== "WACHS" ? "Perth Metropolitan" : undefined;
  return { team: trimmedTeam, ...(service ? { service } : {}), ...(region ? { region } : {}) };
}

/** One key for a team's spellings: the record's "Midland Community Team" is the lookup's "Midland". */
function teamKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/ community team$/u, "");
}

/**
 * D-436 item 8: the catchment the address on the record gives, taken as confirmed. Only when the
 * suburb's reviewed lookup names exactly this one team and the sources give its home region; a
 * contested, unreviewed or unknown suburb, a country team, or a record naming another team is left
 * for the referrer to confirm.
 */
export function catchmentFromAddress(
  suburb: string,
  team: string,
  recordedTeam?: string,
): (CatchmentSuggestion & { readonly region: HomeRegion }) | null {
  if (!suburb.trim() || !team.trim()) return null;
  if (recordedTeam?.trim() && teamKey(recordedTeam) !== teamKey(team)) return null;
  const lookup = lookupCatchment(suburb);
  const teams = catchmentRoutingDestinations(lookup);
  if (lookup.state !== "reviewed" || teams?.length !== 1 || teams[0] !== team.trim()) return null;
  // D-444 (Josh, 14 Dec 2026): a region that comes only from the unverified prototype clinic mapping
  // (`serviceFromTeam`) never confirms by itself; it stays "Suggested" until a person presses the
  // button. Only a region the reviewed documents themselves give (a metro document) may confirm.
  if (!documentFactsFor(suburb).some((fact) => fact.metro)) return null;
  const suggestion = catchmentForSuburb(suburb, team);
  return suggestion?.region ? { ...suggestion, region: suggestion.region } : null;
}

type CatchmentAnswerState = { readonly notKnown: boolean; readonly confirmed: boolean; readonly team: string };

/** The catchment as the letter names it: not known, the confirmed team, or nothing yet. */
export function catchmentLetterWords({ notKnown, confirmed, team }: CatchmentAnswerState): string | undefined {
  if (notKnown) return "Catchment not known";
  return confirmed && team.trim() ? team.trim() : undefined;
}

/** The Catchment row of Before you send. */
export function catchmentReadyRow(answer: CatchmentAnswerState) {
  const { notKnown, confirmed, team } = answer;
  const answered = notKnown || (confirmed && !!team.trim());
  const value = notKnown
    ? "Catchment not known"
    : confirmed
      ? team
      : team.trim()
        ? `${team.trim()}, suggested`
        : "To confirm";
  return { label: "Catchment", value, state: answered ? ("done" as const) : ("follow" as const) };
}
