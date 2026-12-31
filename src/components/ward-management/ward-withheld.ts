/**
 * REG-174: the ward id on a stay whose ward this desk is not told (a community team's catchment
 * client). It names no ward, so nothing can be looked up from it. Only a desk's copy carries it.
 */
export const WARD_WITHHELD_ID = "ward-withheld";
export const WARD_WITHHELD_TEXT = "Ward not shown";

/** What a row says when its ward has no name to show: withheld from this desk, or never recorded. */
export function noWardText(unitId: string): string {
  return unitId === WARD_WITHHELD_ID ? WARD_WITHHELD_TEXT : "Ward not recorded";
}
