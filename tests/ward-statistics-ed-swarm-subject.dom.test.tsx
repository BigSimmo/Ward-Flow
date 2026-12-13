import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatisticsEdSwarm } from "@/components/ward-management/statistics/statistics-ed-swarm";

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
});
