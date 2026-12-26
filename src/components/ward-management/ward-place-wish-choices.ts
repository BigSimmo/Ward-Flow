// "Where they want to be" (clinical sitting 26 Dec 2026, Q28g): the choices and what is kept. Apart from
// the event, so a patient record can name them without importing the engine.
import type { Instant } from "@/components/ward-management/ward-clock";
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
