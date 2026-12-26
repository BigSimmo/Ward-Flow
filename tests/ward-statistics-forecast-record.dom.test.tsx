import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ForecastTrackRecordTiles } from "@/components/ward-management/forecast/forecast-track-record";
import { FORECAST_HISTORY_STORAGE_KEY } from "@/components/ward-management/forecast/forecast-history";
import { dayOf } from "@/components/ward-management/ward-clock";
import { useWardFlowSelect, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function Tiles() {
  const { units, admissions, movements } = useWardFlowSelect("units", "admissions", "movements");
  return <ForecastTrackRecordTiles now={NOW_ANCHOR} units={units} admissions={admissions} movements={movements} />;
}
const tree = () => (
  <WardFlowProvider initialNow={NOW_ANCHOR}>
    <Tiles />
  </WardFlowProvider>
);

describe("Statistics: Expected beds track record", () => {
  it("shows an older saved day with its hours, not scored by bed type, and explains kept dates", () => {
    const first = render(tree());
    const key = Object.keys(window.localStorage).find((name) => name.startsWith(FORECAST_HISTORY_STORAGE_KEY))!;
    const today = JSON.parse(window.localStorage.getItem(key)!)[0];
    const day = dayOf(NOW_ANCHOR);
    expect(today).toMatchObject({ day, kinds: { youth: { now: expect.any(Number), likely: expect.any(Number) } } });
    first.unmount();
    const older = { day: day - 1, at: NOW_ANCHOR - 39 * 60, nowGap: 0, tomorrow: { low: 0, likely: 1, high: 2 } };
    window.localStorage.setItem(key, JSON.stringify([older, today]));

    render(tree());
    fireEvent.click(screen.getByRole("button", { name: "Show the record" }));
    expect(screen.getByText(/39 hours between readings/)).toHaveTextContent(
      "39 hours between readings · not scored by bed type",
    );
    expect(screen.getByTestId("ward-statistics-forecast-miss")).toHaveTextContent("Average miss not shown");
    expect(screen.getByTestId("ward-statistics-forecast-moves")).toHaveTextContent(
      /^A date counts as kept only if .+ \d+ dates? moved on or after the day \(not kept\), \d+ moved before it\./,
    );
  });
});
