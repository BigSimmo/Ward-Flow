/** Whole hours, as a short label ("4h"). */
export const hoursLabel = (minutes: number) => `${Math.round(minutes / 60)}h`;

/**
 * Pull to arrival, banded against the configured pull hold rather than typed hours: under half the
 * hold, the rest of the hold, up to twice the hold, and longer. The labels are the short form a
 * narrow column has room for ("<2h", "2–4h", "8h+"), in minutes when an edge is not a half hour.
 */
export function arrivalBandsFor(holdMinutes: number): Array<{ id: string; label: string; from: number; to: number }> {
  const half = holdMinutes / 2;
  const twice = holdMinutes * 2;
  const unit = half % 30 === 0 ? "h" : "m";
  const edge = (minutes: number) => (unit === "h" ? minutes / 60 : minutes);
  return [
    { id: "half-hold", label: `<${edge(half)}${unit}`, from: 0, to: half },
    { id: "hold", label: `${edge(half)}–${edge(holdMinutes)}${unit}`, from: half, to: holdMinutes },
    { id: "twice-hold", label: `${edge(holdMinutes)}–${edge(twice)}${unit}`, from: holdMinutes, to: twice },
    { id: "longer", label: `${edge(twice)}${unit}+`, from: twice, to: Number.POSITIVE_INFINITY },
  ];
}
