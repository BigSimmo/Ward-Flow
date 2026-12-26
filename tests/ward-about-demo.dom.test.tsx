// F-77 (Audit 15, A15-25): the "About this demo" page. It must say the demo is invented data and not
// for clinical use, name what this browser keeps and sends, and offer Leave the demo only on a site
// with the demo code (the readable `wf_door=1` marker). Settings links to it. All data is synthetic.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/about",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AboutDemoScreen } from "@/components/ward-management/about/about-demo-screen";
import {
  SharedSessionContext,
  type SharedSession,
} from "@/components/ward-management/shell/ward-shared-session-context";
import { WARD_NAV_INTENTIONALLY_UNLISTED } from "@/components/ward-management/ward-nav";
import { screenForPath } from "@/components/ward-management/ward-role-access";

afterEach(() => {
  cleanup();
  document.cookie = "wf_door=; Max-Age=0; Path=/";
});

describe("About this demo (F-77)", () => {
  it("says the demo is invented, not for clinical use, and unendorsed", () => {
    render(<AboutDemoScreen />);
    const page = screen.getByTestId("ward-about-demo");
    expect(screen.getByRole("heading", { level: 1, name: "Never type a real person's details" })).toBeInTheDocument();
    expect(screen.getByTestId("about-figure-pass")).toHaveTextContent("demo pass");
    expect(screen.getByTestId("about-hero-act")).toHaveTextContent("Synthetic data only");
    const isNot = within(screen.getByTestId("about-is-not"));
    expect(isNot.getByText("Connected to any hospital record")).toBeInTheDocument();
    expect(isNot.getByText("Clinical decision support")).toBeInTheDocument();
    expect(isNot.getByText("Approved for clinical use")).toBeInTheDocument();
    expect(page).toHaveTextContent("No health service has endorsed or reviewed this demo.");
    expect(page).toHaveTextContent("No real person's information.");
  });

  it("names what this browser keeps and what is sent", () => {
    render(<AboutDemoScreen />);
    const kept = within(screen.getByTestId("about-kept-facts"));
    expect(kept.getByText("Your demo changes")).toBeInTheDocument();
    expect(kept.getByText("Kept by code or ward name, never a patient's name.")).toBeInTheDocument();
    // The demo pass row left the kept list (its 8 hours stay in the hero figure).
    expect(kept.queryByText("Demo pass")).not.toBeInTheDocument();
    expect(kept.getByText("30 days")).toBeInTheDocument();
    expect(kept.getByText("Demo code cookie")).toBeInTheDocument();
    const sent = within(screen.getByTestId("about-sent-facts"));
    expect(sent.getByText("Nothing you do is saved on a server.")).toBeInTheDocument();
    expect(sent.getByText(/Never a name or anything you typed/)).toBeInTheDocument();
    expect(sent.getByText("Analytics, adverts, other sites")).toBeInTheDocument();
  });

  it("on the signed-in site, says changes are saved to the shared workspace and record openings are logged", () => {
    render(
      <SharedSessionContext.Provider value={{} as SharedSession}>
        <AboutDemoScreen />
      </SharedSessionContext.Provider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Never type a real person's details" })).toBeInTheDocument();
    expect(screen.getByTestId("about-figure-pass")).toHaveTextContent("sign-in limit");
    const page = screen.getByTestId("ward-about-demo");
    expect(page).not.toHaveTextContent("Nothing you do is saved on a server.");
    expect(page).not.toHaveTextContent("Your demo code");
    expect(page).not.toHaveTextContent("Demo pass");
    const sent = within(screen.getByTestId("about-sent-facts"));
    expect(sent.getByText(/Saved to the shared workspace/)).toBeInTheDocument();
    expect(sent.getByText("Opening a patient's record")).toBeInTheDocument();
    const kept = within(screen.getByTestId("about-kept-facts"));
    expect(
      kept.getByText(/This tab only\. Ends when the tab closes, after 15 minutes without use/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("about-leave-demo-hero")).not.toBeInTheDocument();
  });

  it("offers Leave the demo only on a site with the demo code", () => {
    // The marker is remembered once seen (leave-demo.ts), so the "absent" case runs first.
    const { unmount } = render(<AboutDemoScreen />);
    expect(screen.queryByTestId("about-leave-demo-hero")).not.toBeInTheDocument();
    unmount();
    document.cookie = "wf_door=1; Path=/";
    render(<AboutDemoScreen />);
    // V1-17: one Leave the demo button, in the hero; the Leaving card no longer repeats it.
    expect(screen.getByTestId("about-leave-demo-hero")).toHaveTextContent("Leave the demo");
    expect(screen.queryByTestId("about-leave-demo")).not.toBeInTheDocument();
  });

  it("is open to every desk, unlisted in the menus, and linked from Settings", () => {
    expect(screenForPath("/bedchart/about")).toEqual({ screen: "about" });
    expect(WARD_NAV_INTENTIONALLY_UNLISTED.get("/bedchart/about")).toMatch(/Settings/);
    const settings = readFileSync(
      join(process.cwd(), "src/components/ward-management/settings/settings-help-and-demo.tsx"),
      "utf8",
    );
    expect(settings).toContain('href="/bedchart/about"');
  });
});
