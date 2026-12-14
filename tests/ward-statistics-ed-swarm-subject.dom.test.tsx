import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatisticsEdSwarm, edSwarmShownRows } from "@/components/ward-management/statistics/statistics-ed-swarm";

vi.mock("next/link", () => ({ default: (props: { href: string }) => <a {...props} /> }));
afterEach(cleanup);

describe("one-ED page swarm (V4-21)", () => {
  it("tints and names only the page's own ED row", () => {
    const { container } = render(
      <StatisticsEdSwarm
        subjectId="ed-a"
        rows={[
          { id: "ed-a", name: "Synthetic ED A", entries: [] },
          { id: "ed-b", name: "Synthetic ED B", href: "/b", entries: [] },
        ]}
      />,
    );
    const subject = container.querySelectorAll("g[data-subject]");
    expect(subject).toHaveLength(1);
    expect(subject[0]).toHaveTextContent("Synthetic ED A");
    expect(subject[0].querySelector("rect")).not.toBeNull();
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
