import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { HelpNews } from "@/components/ward-management/help/ward-help-views";

afterEach(cleanup);

it("marks a change to how people work in Help's What's new list (D-331)", () => {
  render(
    <HelpNews
      entries={[
        { id: "2026-12-01-a", date: "2026-12-01", line: "Tidier lists." },
        { id: "2026-12-01-b", date: "2026-12-01", line: "ED requests changed.", workflow: true, desks: ["ed"] },
      ]}
      unread={0}
      onSeen={() => {}}
    />,
  );
  const list = screen.getByTestId("ward-help-new");
  expect(list).toHaveTextContent("Changes how you work. ED requests changed.");
  expect(list).not.toHaveTextContent("Changes how you work. Tidier lists.");
});
