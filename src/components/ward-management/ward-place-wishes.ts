// "Where they want to be" (clinical sitting 26 Dec 2026, Q28g): where the person, and their family,
// want them to be. Chosen from a list, never typed. It guides staff only: nothing sorts, blocks or
// matches a bed on it.
import type { AuditDecision } from "./ward-audit";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";

export const PLACE_WISHES = [
  "close_to_home",
  "close_to_family",
  "where_they_are",
  "any_suitable_bed",
  "home_with_community_care",
  "no_preference",
] as const;
export type PlaceWish = (typeof PLACE_WISHES)[number];

export const PLACE_WISH_LABEL: Record<PlaceWish, string> = {
  close_to_home: "Close to home",
  close_to_family: "Close to family or carer",
  where_they_are: "Stay where they are now",
  any_suitable_bed: "Any suitable bed",
  home_with_community_care: "At home with community care",
  no_preference: "No preference",
};

export const PLACE_WISH_SIDES = ["person", "family"] as const;
export type PlaceWishSide = (typeof PLACE_WISH_SIDES)[number];
export const PLACE_WISH_SIDE_LABEL: Record<PlaceWishSide, string> = { person: "The person", family: "Family" };

type PlaceWishEntry = { choice: PlaceWish; at: Instant; by: WardFlowRole };
/** The answer now, with every earlier one kept, oldest first. */
export type PlaceWishRecord = PlaceWishEntry & { earlier?: PlaceWishEntry[] };
export type PlaceWishes = Partial<Record<PlaceWishSide, PlaceWishRecord>>;

export type PlaceWishEvent = {
  type: "RECORD_PLACE_WISH";
  role: WardFlowRole;
  now: Instant;
  patientId: string;
  side: PlaceWishSide;
  choice: PlaceWish;
};

export function reducePlaceWish(
  state: WardFlowState,
  event: PlaceWishEvent,
  patient: Patient | undefined,
  decision: AuditDecision,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
): WardFlowState {
  if (!patient) return reject(state, event, "That patient record could not be found.");
  if (!PLACE_WISH_SIDES.includes(event.side) || !PLACE_WISHES.includes(event.choice))
    return reject(state, event, "Choose where they want to be from the list.");
  const current = patient.placeWishes?.[event.side];
  if (current?.choice === event.choice) return reject(state, event, "That is already recorded.");
  const earlier = current
    ? [...(current.earlier ?? []), { choice: current.choice, at: current.at, by: current.by }]
    : undefined;
  const record: PlaceWishRecord = {
    choice: event.choice,
    at: event.now,
    by: event.role,
    ...(earlier ? { earlier } : {}),
  };
  decision.outcome = "accepted";
  decision.reasonCode = "none";
  return {
    ...state,
    patients: state.patients.map((candidate) =>
      candidate.id === patient.id
        ? { ...candidate, placeWishes: { ...candidate.placeWishes, [event.side]: record } }
        : candidate,
    ),
  };
}
