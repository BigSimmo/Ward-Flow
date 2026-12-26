/** A short label that never rounds a limit away: "4h", "30 min", "1h 30 min". */
export const hoursLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round((minutes - hours * 60) * 10) / 10;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest} min`;
};

/**
 * Pull to arrival, banded against the configured pull hold rather than typed hours: under half the
 * hold, the rest of the hold, up to twice the hold, and longer.
 */
export function arrivalBandsFor(holdMinutes: number): Array<{ id: string; label: string; from: number; to: number }> {
  const half = holdMinutes / 2;
  const twice = holdMinutes * 2;
  return [
    { id: "half-hold", label: `Under ${hoursLabel(half)}`, from: 0, to: half },
    { id: "hold", label: `${hoursLabel(half)} to ${hoursLabel(holdMinutes)}`, from: half, to: holdMinutes },
    { id: "twice-hold", label: `${hoursLabel(holdMinutes)} to ${hoursLabel(twice)}`, from: holdMinutes, to: twice },
    { id: "longer", label: `Over ${hoursLabel(twice)}`, from: twice, to: Number.POSITIVE_INFINITY },
  ];
}
