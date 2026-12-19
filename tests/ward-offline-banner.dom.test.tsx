import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardOfflineBanner, offlineNoticeLines } from "@/components/ward-management/shell/ward-offline-banner";
import {
  recordRequestDuration,
  resetSlowConnection,
  SLOW_REQUEST_MS,
  SLOW_REQUESTS_IN_A_ROW,
} from "@/components/ward-management/ward-slow-connection";
import { WardSharedSaveContext } from "@/components/ward-management/shell/ward-shared-save-context";

function setOnline(value: boolean) {
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(value);
}

describe("WardOfflineBanner", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows nothing while the browser is online", () => {
    setOnline(true);
    render(<WardOfflineBanner />);
    expect(screen.queryByTestId("ward-offline-banner")).toBeNull();
  });

  it("appears on the offline event and goes away on the online event", () => {
    setOnline(true);
    render(<WardOfflineBanner />);
    act(() => {
      setOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status").textContent).toMatch(/^You're offline\./u);
    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByTestId("ward-offline-banner")).toBeNull();
  });

  it("marks the drawn note so the layout can hold it while a higher note is pinned", () => {
    setOnline(false);
    render(<WardOfflineBanner practice={false} />);
    expect(screen.getByTestId("ward-offline-banner").hasAttribute("data-wf-offline-note")).toBe(true);
  });

  it("writes nothing to browser storage", () => {
    setOnline(false);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<WardOfflineBanner />);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("counts the saves waiting on this page and asks to keep it open (D-339 item 6)", () => {
    setOnline(false);
    render(
      <WardSharedSaveContext.Provider
        value={{ unconfirmedSave: true, status: "unavailable", error: null, retry: () => {}, pendingCount: 3 }}
      >
        <WardOfflineBanner />
      </WardSharedSaveContext.Provider>,
    );
    expect(screen.getByTestId("ward-offline-banner").textContent).toContain(
      "3 changes waiting to save. Keep this page open.",
    );
  });
});

/** Item 60: the slow connection message lives in the same banner, with no control, and is not an offline line. */
describe("WardOfflineBanner: slow connection", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    act(() => resetSlowConnection());
  });

  it("stays quiet after one slow request and shows after several, then clears on a quick one", () => {
    setOnline(true);
    render(<WardOfflineBanner />);
    act(() => recordRequestDuration(SLOW_REQUEST_MS + 1000));
    expect(screen.queryByTestId("ward-slow-connection-banner")).toBeNull();
    act(() => {
      for (let i = 1; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS + 1000);
    });
    const note = screen.getByTestId("ward-slow-connection-banner");
    expect(note.textContent).toMatch(/^Slow connection\./u);
    expect(note.querySelector("button, a")).toBeNull();
    expect(screen.queryByTestId("ward-offline-banner")).toBeNull();
    act(() => recordRequestDuration(100));
    expect(screen.queryByTestId("ward-slow-connection-banner")).toBeNull();
  });

  it("offline wins: the offline line shows, not the slow one", () => {
    setOnline(false);
    act(() => {
      for (let i = 0; i < SLOW_REQUESTS_IN_A_ROW; i += 1) recordRequestDuration(SLOW_REQUEST_MS + 1000);
    });
    render(<WardOfflineBanner />);
    expect(screen.getByTestId("ward-offline-banner")).toBeTruthy();
    expect(screen.queryByTestId("ward-slow-connection-banner")).toBeNull();
  });
});

/** D-339 item 6: the notice gives the pack's taken time and this desk's last print, never "printed or saved". */
describe("offlineNoticeLines", () => {
  const now = 14 * 60 + 30; // 2:30 pm on the opening day
  const base = { lastUpdatedAt: null, waiting: 0, packTakenAt: null, lastPrintedAt: null, now };

  it("gives the pack's taken time and the last print here", () => {
    const lines = offlineNoticeLines({ ...base, packTakenAt: 14 * 60, lastPrintedAt: 7 * 60 + 5 });
    expect(lines.pack).toBe("If BedChart stops: downtime pack taken 2:00 pm, last printed here 7:05 am.");
    expect(lines.pack).not.toMatch(/printed or saved/u);
  });

  it("says never printed here, and to print it now", () => {
    expect(offlineNoticeLines({ ...base, packTakenAt: 14 * 60 }).pack).toBe(
      "If BedChart stops: downtime pack taken 2:00 pm, never printed here. Print it now.",
    );
  });

  it("with no pack held, names the last print here, or that none was printed", () => {
    expect(offlineNoticeLines({ ...base, lastPrintedAt: 7 * 60 + 5 }).pack).toBe(
      "If BedChart stops, use the downtime pack last printed here 7:05 am.",
    );
    expect(offlineNoticeLines(base).pack).toBe("If BedChart stops: no downtime pack printed here yet.");
  });

  it("adds the last update and the waiting saves, one or many", () => {
    expect(offlineNoticeLines({ ...base, lastUpdatedAt: 13 * 60 + 42, waiting: 1 }).status).toBe(
      "You can keep working. Other people's changes will not show until you are back online. Last updated 1:42 pm. 1 change waiting to save. Keep this page open.",
    );
    expect(offlineNoticeLines(base).status).not.toMatch(/waiting|Last updated/u);
  });

  it("leaves out the other-people sentence in local mode (MECH-14)", () => {
    expect(offlineNoticeLines({ ...base, shared: false }).status).toBe("You can keep working.");
    expect(offlineNoticeLines({ ...base, shared: true }).status).toContain("Other people's changes");
  });
});
