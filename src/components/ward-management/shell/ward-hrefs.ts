/**
 * The two addresses the alerts figures need, in a file that imports nothing, so the facade, the nav and
 * the figures can all read them without importing each other. Everyone else takes them from the facade
 * (`unitHref`) and the nav (`WARD_ALERTS_HREF`), which pass them on.
 */
export const WARD_ALERTS_HREF = "/bedchart/alerts";

export function unitHref(unitId: string): string {
  return `/bedchart/ward/${encodeURIComponent(unitId)}`;
}
