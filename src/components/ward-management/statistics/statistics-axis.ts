/**
 * The top of a bar-list axis that is never below the largest value.
 *
 * Passed as `BarList`'s `max`, it rounds the top up to the next round step, so bars that are parts of
 * one whole leave a little track showing.
 */
export function axisMax(values: readonly number[], count = 4): number {
  const largest = Math.max(1, ...values);
  const rough = largest / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough;
  return Math.ceil(largest / step - 1e-9) * step;
}
