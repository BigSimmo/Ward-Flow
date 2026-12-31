import type { BedItem } from "./ward-beds-matrix";
import { surnamesClash } from "../ward-same-name";

/**
 * The Bed board's pick up and place helper (v10 pass 3, ward page). Pure: which beds a picked up
 * person fits, why a bed does not, and the sentence the board says. The engine still decides:
 * `PLACE_IN_BED` and `ACCEPT_REFERRAL` refuse anything these rules let through by mistake.
 */
export type BoardPick = { name: string; umrn?: string } &
  /** A referral waiting for this ward's answer, placed with `ACCEPT_REFERRAL` and a bed number. */
  (
    | {
        kind: "referral";
        referralId: string;
        secureBedNeeded: boolean;
        accepted?: boolean;
        startsJourney?: boolean;
        heldBed?: number;
      }
    /** A person the coordinator referred to this ward, placed with `ACCEPT_IN_PRINCIPLE` and a bed number. */
    | {
        kind: "movement";
        movementId: string;
        secureBedNeeded: boolean;
        /** REG-29 (26 Dec 2026): already accepted here, so choosing a bed pulls it. */
        accepted?: boolean;
        /** The bed this ward already holds for them, which is theirs to be pulled into. */
        heldBed?: number;
      }
    /** A current stay moved to another bed with `PLACE_IN_BED`. */
    | { kind: "stay"; admissionId: string; fromBed: number }
  );

export type BoardBed = Pick<
  BedItem,
  "bedNumber" | "status" | "designation" | "heldFor" | "heldNotPulled" | "preparing"
>;

/**
 * The Bed board's ready figure, one rule for the header and each pod (integration QA, 3 Nov 2026):
 * a Ready tile not held for a placed person. A bed still being made ready is not Ready and is
 * counted beside it (D-179 item 8, Josh 13 Nov 2026). Read from the tiles, so a placement lowers
 * the figure as soon as the bed shows the person.
 */
export function boardReadyCounts(beds: readonly BoardBed[]): { ready: number; beingMadeReady: number } {
  const free = beds.filter((bed) => bed.status === "ready" && bed.heldFor === undefined);
  const beingMadeReady = free.filter((bed) => bed.preparing).length;
  return { ready: free.length - beingMadeReady, beingMadeReady };
}

function heldForPick(bed: BoardBed, pick: BoardPick): boolean {
  const theirs = pick.kind === "movement" || (pick.kind === "referral" && pick.accepted === true);
  return theirs && pick.heldBed === Number(bed.bedNumber);
}

/** A free bed, not held for anyone else, not still being made ready, and locked when the referral needs a secure bed on a mixed ward. */
export function bedFits(bed: BoardBed, pick: BoardPick | null, isMixed: boolean): boolean {
  if (pick === null || bed.status !== "ready" || bed.preparing) return false;
  // PJ-02 and REG-29: a bed already named or held for this same person is theirs to pull.
  if (bed.heldFor !== undefined && !heldForPick(bed, pick)) return false;
  if (pick.kind !== "stay" && pick.secureBedNeeded && isMixed && bed.designation !== "Locked") return false;
  return true;
}

/** The board and reducer preserve open-first selection when either numbered designation is offered. */
export function boardBedFits(
  beds: readonly BoardBed[],
  bed: BoardBed,
  pick: BoardPick | null,
  isMixed: boolean,
): boolean {
  if (!bedFits(bed, pick, isMixed)) return false;
  if (
    pick &&
    pick.kind !== "stay" &&
    !pick.secureBedNeeded &&
    isMixed &&
    bed.designation === "Locked" &&
    beds.some((candidate) => candidate.designation === "Open" && bedFits(candidate, pick, isMixed))
  )
    return false;
  return true;
}

/** Why `bed` does not fit, as the end of "Bed 07 does not fit, …". */
export function whyBedDoesNotFit(bed: BoardBed, pick: BoardPick, isMixed: boolean, beds?: readonly BoardBed[]): string {
  if (bed.status === "closed") return "it is closed";
  if (bed.heldFor !== undefined) return `it is ${bed.heldNotPulled ? "held" : "pulled"} for ${bed.heldFor}`;
  if (bed.status !== "ready") return "it is taken";
  if (bed.preparing) return "it is still being made ready";
  if (pick.kind !== "stay" && pick.secureBedNeeded && isMixed && bed.designation !== "Locked")
    return `${pick.name} needs a locked bed`;
  if (beds && bedFits(bed, pick, isMixed) && !boardBedFits(beds, bed, pick, isMixed))
    return "an open bed is available and must be chosen first";
  return "it is not free";
}

export function fitCount(beds: readonly BoardBed[], pick: BoardPick | null, isMixed: boolean): number {
  return beds.filter((bed) => boardBedFits(beds, bed, pick, isMixed)).length;
}

/**
 * WH8 (Josh, 3 Nov 2026): the short reason a lit bed shows while someone is picked up. The engine's
 * rules already chose which beds fit, so this only says which rule the bed met.
 */
export function fitReason(bed: BoardBed, pick: BoardPick, isMixed: boolean): string {
  if (heldForPick(bed, pick)) return "Held for them";
  if (pick.kind !== "stay" && pick.secureBedNeeded && isMixed) return "Locked, as needed";
  if (isMixed && bed.designation === "Open") return "Open bed";
  if (isMixed && bed.designation === "Locked") return "Locked bed";
  return "Free now";
}

/** The question the board asks before a placement is sent, and the button that sends it. */
export function placeQuestion(pick: BoardPick, bedNumber: number): { ask: string; send: string } {
  const bed = bedNumberLabel(bedNumber);
  if (pick.kind === "stay") {
    return {
      ask: `Move ${pick.name} from bed ${bedNumberLabel(pick.fromBed)} to bed ${bed}?`,
      send: `Move to bed ${bed}`,
    };
  }
  if (pick.kind !== "referral" && pick.accepted)
    return { ask: `Pull bed ${bed} for ${pick.name}? Their acceptance stays as it is.`, send: `Pull bed ${bed}` };
  if (pick.kind === "referral" && pick.accepted) {
    if (pick.startsJourney)
      return { ask: `Pull bed ${bed} for ${pick.name}? You check their facts first.`, send: `Pull bed ${bed}` };
    return { ask: `Pull bed ${bed} for ${pick.name}? Their acceptance stays as it is.`, send: `Pull bed ${bed}` };
  }
  if (pick.kind === "movement") {
    return {
      ask: `Hold bed ${bed} for ${pick.name}? This accepts them in principle. The bed is not pulled yet.`,
      send: `Hold bed ${bed}`,
    };
  }
  if (pick.startsJourney)
    return {
      ask: `Pull bed ${bed} for ${pick.name}? This accepts the referral, then you check their facts.`,
      send: "Accept and pull the bed",
    };
  return { ask: `Place ${pick.name} in bed ${bed}? This accepts the referral.`, send: `Place in bed ${bed}` };
}

export function bedNumberLabel(bed: number | string): string {
  return String(bed).padStart(2, "0");
}

/** What the board says after a pick up. */
export function pickedUpSay(pick: BoardPick, fits: number): string {
  const who = pick.kind === "stay" ? `${pick.name} from bed ${bedNumberLabel(pick.fromBed)}` : pick.name;
  if (fits === 0)
    return `Picked up ${who}. No free bed fits. Put down${pick.kind === "stay" ? "" : ", then use Coming and going"}.`;
  return `Picked up ${who}. ${fits} ${fits === 1 ? "bed fits" : "beds fit"}. Choose a lit bed, then confirm, or Put down.`;
}

export const BOARD_RESTING_SAY = "Choose who needs a bed, then a lit bed. To move someone, open their bed.";

/**
 * A name as surname and given name. The ward's records give the formal "Surname, Given" form; the
 * plain "Given Surname" form is read too.
 */
export function nameParts(name: string): { last: string; given: string } | null {
  const comma = name.indexOf(",");
  if (comma > 0) {
    const last = name.slice(0, comma).trim();
    const given =
      name
        .slice(comma + 1)
        .trim()
        .split(/\s+/)[0] ?? "";
    return last && given ? { last, given } : null;
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return null;
  return { last: parts[parts.length - 1]!, given: parts[0]! };
}

/**
 * The "surname|given" keys of occupants who look alike on this board: the same surname, or (Audit 1,
 * Josh 20 Oct, CS-16) one surname the start of the other, as Kestrel and Kestrelworth. H-23 (5 Dec
 * 2026): the given name no longer has to match. Each of them then shows the UMRN's last two digits after the given name.
 */
export function lookAlikeKeys(beds: readonly BedItem[]): Set<string> {
  const occupants: { key: string; last: string; given: string }[] = [];
  for (const bed of beds) {
    if (bed.status === "ready" || bed.status === "closed" || bed.status === "incoming") continue;
    const split = bed.patientAlias ? nameParts(bed.patientAlias) : null;
    if (split === null) continue;
    const last = split.last.toLowerCase();
    const given = split.given.toLowerCase();
    occupants.push({ key: `${last}|${given}`, last, given });
  }
  const set = new Set<string>();
  occupants.forEach((one, index) => {
    for (const other of occupants.slice(index + 1)) {
      // Clinical hazard H-23 (5 Dec 2026): any two occupants of the ward with one surname look alike,
      // whatever their given names, so the given-name test is gone.
      if (!surnamesClash(one.last, other.last)) continue;
      set.add(one.key).add(other.key);
    }
  });
  return set;
}
