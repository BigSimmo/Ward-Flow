import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { TodayChart } from "@/components/ward-management/alerts/alerts-visuals";

it("shows only in-range timestamps and broadcasts that overlap the chart", () => {
  const onPick = vi.fn();
  render(
    <TodayChart
      now={600}
      onPick={onPick}
      raised={[
        { id: "old", at: 239, shape: "wait", title: "Old referral" },
        { id: "edge", at: 240, shape: "wait", title: "Referral exactly six hours ago" },
      ]}
      acted={[
        { id: "old-action", at: 239, shape: "done", title: "Old action" },
        { id: "recent-action", at: 550, shape: "done", title: "Recent action" },
      ]}
      broadcasts={[
        { id: "finished", from: 200, until: 239, title: "Old broadcast" },
        { id: "ongoing", from: 200, until: 620, title: "Broadcast overlaps chart" },
      ]}
    />,
  );

  expect(screen.queryByRole("button", { name: "Old referral" })).toBeNull();
  expect(screen.queryByText("Old action")).toBeNull();
  expect(screen.queryByText("Old broadcast")).toBeNull();
  expect(screen.getByText("Recent action")).toBeInTheDocument();
  expect(screen.getByText("Broadcast overlaps chart")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Referral exactly six hours ago" }));
  expect(onPick).toHaveBeenCalledWith("edge");
});
