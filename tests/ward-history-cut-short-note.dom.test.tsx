// @vitest-environment jsdom
/**
 * D-338: History says plainly when the archive read was cut short, and says nothing otherwise.
 * Synthetic data only.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let shared: { archiveCutShort?: boolean } | undefined;
vi.mock("@/components/ward-management/ward-flow-provider", () => ({
  useWardFlowSelect: () => ({ shared }),
}));

import {
  HISTORY_CUT_SHORT_NOTE,
  HistoryCutShortNote,
} from "../src/components/ward-management/referrals/history-cut-short-note";

afterEach(cleanup);

describe("HistoryCutShortNote", () => {
  it("shows one plain line when the archive was cut short", () => {
    shared = { archiveCutShort: true };
    render(<HistoryCutShortNote />);
    expect(screen.getByTestId("ward-history-cut-short").textContent).toBe(HISTORY_CUT_SHORT_NOTE);
  });

  it("shows nothing when the archive was read whole, on a local board, or on an older server", () => {
    for (const value of [{}, { archiveCutShort: false }, undefined]) {
      shared = value;
      const { container, unmount } = render(<HistoryCutShortNote />);
      expect(container.textContent).toBe("");
      unmount();
    }
  });
});
