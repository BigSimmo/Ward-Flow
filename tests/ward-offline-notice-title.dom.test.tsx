import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/wf/toast-provider";
import { WardOfflineLinks } from "@/components/ward-management/shell/ward-offline-links";
import { WARD_OFFLINE_SAVED_NOTE } from "@/components/ward-management/ward-offline-copy";

/*
 * P133 (approved by Josh, 27 Oct 2026): the offline link notice says plainly that the page
 * will open once the connection is back. Friction S4 (D-373): it also names the page. The body line is the existing text, unchanged.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

describe("P133: offline link notice wording", () => {
  it("shows the approved title and keeps the existing body", () => {
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    render(
      <ToastProvider offlineNote={WARD_OFFLINE_SAVED_NOTE}>
        <WardOfflineLinks />
        <a href="/bedchart/elsewhere">Elsewhere</a>
      </ToastProvider>,
    );
    const link = screen.getByRole("link", { name: "Elsewhere" });
    act(() => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    const toast = screen.getByTestId("toast");
    expect(toast).toHaveTextContent("You're offline. Elsewhere opens once you're back online.");
    expect(toast).toHaveTextContent("This page keeps working.");
  });

  it("names the page alone, not a dock tab's count", () => {
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    render(
      <ToastProvider offlineNote={WARD_OFFLINE_SAVED_NOTE}>
        <WardOfflineLinks />
        <a href="/bedchart/waiting" data-testid="ward-phone-dock-link">
          <span aria-hidden="true">47</span>
          <span>Waiting</span>
          <span className="sr-only">, 47 waiting in ED</span>
        </a>
      </ToastProvider>,
    );
    const link = screen.getByRole("link");
    act(() => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(screen.getByTestId("toast")).toHaveTextContent("You're offline. Waiting opens once you're back online.");
  });
});
