// FE-60 (D-710, Josh): when a forecast's range runs from short to spare, the single figure would read
// as a firm answer, so the range leads and the single figure is not shown. Any other range keeps the
// single figure first. One rule and one wording for every place the forecast's figure shows.
type ForecastRange = { low: number; likely: number; high: number };

export function runsShortToSpare(range: Pick<ForecastRange, "low" | "high">): boolean {
  return range.low < 0 && range.high > 0;
}

/** "4 short to 2 spare", or the single figure when the range does not cross from short to spare. */
export function forecastLead(range: ForecastRange, words: (value: number) => string): string {
  return runsShortToSpare(range) ? `${words(range.low)} to ${words(range.high)}` : words(range.likely);
}
