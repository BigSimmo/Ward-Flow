/*
 * Sample step-down and hostel places (mock-up, item 139, Josh 18 Dec 2026).
 *
 * SAMPLE figures only: every name below is invented. This is a pilot question and needs an outside
 * data owner before anything real is shown, so nothing here is built to be live. The one place the
 * sample lives; the card reads it and nothing else. Read only: no booking, no ranking (D-71).
 */
export type StepDownPlaceType = "Step-down" | "Psychiatric hostel" | "Supported accommodation";

export type StepDownPlace = {
  id: string;
  name: string;
  type: StepDownPlaceType;
  area: string;
  placesFree: number;
  /** Clock time the figure was recorded, in the app's on-screen format. */
  asAt: string;
};

export const STEP_DOWN_SAMPLE_NOTE = "Sample figures. Needs a data owner before use.";

export const STEP_DOWN_SAMPLE_PLACES: readonly StepDownPlace[] = [
  {
    id: "sd-1",
    name: "Wattle Grove step-down (synthetic)",
    type: "Step-down",
    area: "North metro",
    placesFree: 2,
    asAt: "8:30 am",
  },
  {
    id: "sd-2",
    name: "Karri House step-down (synthetic)",
    type: "Step-down",
    area: "South metro",
    placesFree: 0,
    asAt: "8:30 am",
  },
  {
    id: "sd-3",
    name: "Jarrah Lodge hostel (synthetic)",
    type: "Psychiatric hostel",
    area: "East metro",
    placesFree: 1,
    asAt: "9:05 am",
  },
  {
    id: "sd-4",
    name: "Bluebush Court hostel (synthetic)",
    type: "Psychiatric hostel",
    area: "South metro",
    placesFree: 3,
    asAt: "9:05 am",
  },
  {
    id: "sd-5",
    name: "Saltbush Place (synthetic)",
    type: "Supported accommodation",
    area: "Peel",
    placesFree: 1,
    asAt: "7:50 am",
  },
  {
    id: "sd-6",
    name: "Coastal Gardens (synthetic)",
    type: "Supported accommodation",
    area: "North metro",
    placesFree: 0,
    asAt: "7:50 am",
  },
];
