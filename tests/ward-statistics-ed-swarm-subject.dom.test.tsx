import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatisticsEdSwarm, edSwarmShownRows } from "@/components/ward-management/statistics/statistics-ed-swarm";
import { allEmergencyDepartments } from "@/components/ward-management/ward-sites";

vi.mock("next/link", () => ({ default: (props: { href: string }) => <a {...props} /> }));
afterEach(cleanup);

describe("one-ED page swarm (V4-21)", () => {
  it("tints only the page's own ED row", () => {
    const { container } = render(
      <StatisticsEdSwarm
        subjectId="ed-a"
        rows={[
          { id: "ed-a", entries: [] },
          { id: "ed-b", href: "/b", entries: [] },
        ]}
      />,
    );
    const subject = container.querySelectorAll("g[data-subject]");
    expect(subject).toHaveLength(1);
    expect(subject[0].querySelector("rect")).not.toBeNull();
  });

  it("names an ED by its short name, with the full name for a screen reader and in the link", () => {
    const ed = allEmergencyDepartments().find((entry) => entry.siteCode === "RPH")!;
    render(<StatisticsEdSwarm rows={[{ id: ed.id, href: "/rph", entries: [], acceptedNotPulled: 1 }]} />);
    expect(screen.getByText("RPH ED")).toBeInTheDocument();
    expect(screen.getByText(`(${ed.name})`)).toBeInTheDocument();
    expect(screen.getByRole("link").getAttribute("aria-label")).toContain(ed.name);
  });

  it("names an ED with nobody waiting once, short on screen and in full for a screen reader", () => {
    const ed = allEmergencyDepartments().find((entry) => entry.siteCode === "RPH")!;
    render(<StatisticsEdSwarm rows={[{ id: ed.id, href: "/rph", entries: [] }]} />);
    expect(screen.getByText("RPH ED")).toBeInTheDocument();
    expect(screen.getByText(`None waiting: ${ed.name}`)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("folded, draws the page's ED first and the next four; open, every row with it first", () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({ id: `ed-${index}` }));
    expect(edSwarmShownRows(rows, "ed-7", false).map((row) => row.id)).toEqual([
      "ed-7",
      "ed-0",
      "ed-1",
      "ed-2",
      "ed-3",
    ]);
    expect(edSwarmShownRows(rows, "ed-7", true)).toHaveLength(10);
    expect(edSwarmShownRows(rows, "ed-7", true)[0]?.id).toBe("ed-7");
    expect(edSwarmShownRows(rows.slice(0, 3), "ed-1", false)).toHaveLength(3);
  });
});
