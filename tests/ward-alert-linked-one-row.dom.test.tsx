import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LinkedAlertItem } from "@/components/ward-management/ward-alert-linked-group";
import type { QueueEntry } from "@/components/ward-management/alerts/alerts-queue";

const entry = (id: string, title: string, tone: string, detail = ""): QueueEntry =>
  ({
    item: { id, title, tone, detail, movementId: "m1" },
    subject: { displayName: "Test, Person", umrn: "UM000001" },
    group: "act",
  }) as unknown as QueueEntry;

describe("one record, two alerts (psychology audit P25)", () => {
  it("draws one row for the worse alert and the other as an Also button that opens it", () => {
    const calm = entry("a", "Bed hold expired", "warning");
    const red = entry("b", "Chase transport", "danger");
    const onOpen = vi.fn();
    render(
      <LinkedAlertItem
        item={{ kind: "linked", key: "movement:m1", entries: [calm, red], sections: [0, 0] }}
        sectionLabels={["Act now"]}
        listClassName=""
        renderEntry={(e) => <li key={e.item.id}>{e.item.title}</li>}
        onOpen={onOpen}
      />,
    );
    // The folded alert is counted in the Act now figure, so the row says it is there. V1-11: one
    // "+N more" chip that opens the other alerts in place.
    expect(screen.getByText("+1 more on this record")).toBeInTheDocument();
    fireEvent.click(screen.getByText("+1 more on this record"));
    expect(screen.getAllByText("Chase transport")).toHaveLength(1);
    expect(screen.getAllByText("Bed hold expired")).toHaveLength(1);
    expect(screen.getByText("Bed hold expired").tagName).toBe("BUTTON");
    fireEvent.click(screen.getByRole("button", { name: /Open Bed hold expired/ }));
    expect(onOpen).toHaveBeenCalledWith(calm);
  });
});
