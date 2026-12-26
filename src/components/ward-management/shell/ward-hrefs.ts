/**
 * The ward address, in a file that imports nothing, so the facade and the alerts figures can both read
 * it without importing each other. Everyone else takes it from the facade (`unitHref`).
 */
export function unitHref(unitId: string): string {
  return `/bedchart/ward/${encodeURIComponent(unitId)}`;
}
