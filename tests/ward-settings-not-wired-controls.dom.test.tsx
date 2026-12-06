import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Same reason as every sibling settings dom suite: this screen renders next/link anchors and
// jsdom cannot provide an App Router context.
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The desk drawer ("Go to a desk") asks for the router, which jsdom cannot mount either.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/bedchart/settings",
  useSearchParams: () => new URLSearchParams(),
}));

import { OperatorSwitcherModal } from "@/components/ward-management/settings/operator-switcher-modal";
import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import { findSettings, SETTINGS_SEARCH_ENTRIES } from "@/components/ward-management/settings/settings-search-index";
import { findRedesignSettings } from "@/components/ward-management/settings/settings-tabs";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { ToastProvider } from "@/components/wf";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * Per owner decision D4 (docs/history/plans-2026-09/2026-09-16-drawings-new-look-with-rules.md), a
 * control the engine cannot back is kept visible but says exactly "Not wired in this prototype."
 * Per D5, Mental Health Act section numbers, the word "statutory" and invented time limits do not
 * appear in prototype copy.
 *
 * History: nine clinical controls (Form 4A warning, Text all services, Clearance bed buffer, Bay and
 * gender rules, Specialling limit, Form 1A before involuntary, Escort before transport, Authorised bed
 * check, Chief Psychiatrist audit) carried this label from 16 September 2026. The Workspaces rebuild
 * (8 Oct 2026, Josh: "remove anything unnecessary") retired them with the old page. The new page has
 * its own Preview settings, and this suite now holds every one of them to the same rule.
 *
 * Site review (12 Oct 2026): Preview controls are no longer `aria-disabled`. Each works like any
 * other control and says it is not wired when pressed (archived D-16), so nothing reads as refused.
 *
 * Overall review, 20 Oct 2026 (Josh accepted): "hide every not-wired button in the pilot build, so
 * nothing on screen pretends to work." D-72 then deleted the Preview settings outright; the last
 * suite below renders the screen as each build to prove none of them comes back.
 */

const NOT_WIRED = "Not wired in this prototype.";

// dispatch/escalate/enforce/block/statutory claims and MHA section references: the shape of every
// false operational claim the retired controls carried before D4/D5.
const FORBIDDEN_CLAIM = /dispatch|escalat|enforc|block|statutory|section \d/i;

// Settings by role (Josh, 3 Nov 2026, ST1): one page of sections, each a [data-pane]. The coordinator's
// page on the demo site has these five; Demo tools is a plain section, checked as it stands.
const SECTIONS = ["rules", "alerts", "display", "you", "demo"] as const;

function sectionPane(name: (typeof SECTIONS)[number]): HTMLElement {
  const pane = screen.getByRole("main").querySelector<HTMLElement>(`[data-pane="${name}"]`);
  expect(pane, `the ${name} section did not show`).not.toBeNull();
  return pane!;
}

function renderSettings() {
  render(
    <ToastProvider>
      <WardFlowProvider>
        <SettingsScreen />
      </WardFlowProvider>
    </ToastProvider>,
  );
}

describe("settings screen: every Preview control says it is not wired", () => {
  // Site review (12 Oct 2026): the coordinator is never shown a greyed or refused control. A Preview
  // control works like any other (archived D-16): it is not aria-disabled, and pressing it says
  // "<name> is not wired in this prototype." The only aria-disabled controls left are a wired
  // stepper at its bound and Alerts on this device, whose row says why (tests/ward-phone-push.dom.test.tsx).
  it.each(SECTIONS.map((name) => ({ name })))("$name: no Preview control is greyed", ({ name }) => {
    renderSettings();
    const pane = sectionPane(name);
    const greyed = Array.from(pane.querySelectorAll<HTMLElement>('[aria-disabled="true"], [disabled]')).filter(
      (control) =>
        !/^(Increase|Decrease) /.test(control.getAttribute("aria-label") ?? "") &&
        !control.closest("[data-setting='device-alerts']") &&
        // A form's own submit waits for its field, and says so beside it.
        control.getAttribute("type") !== "submit",
    );
    expect(greyed.map((control) => control.outerHTML.slice(0, 100))).toEqual([]);
  });

  // D-72 (build or delete each unfinished control, defaulting to delete): every Preview setting was
  // deleted, so no section carries a Preview tag or the D4 sentence, and the cases above check wired
  // controls only.
  it.each(SECTIONS.map((name) => ({ name })))("$name: shows no Preview control and no D4 sentence", ({ name }) => {
    renderSettings();
    const pane = sectionPane(name);
    expect(pane.textContent).not.toContain(NOT_WIRED);
    expect(pane.textContent).not.toMatch(/\bPreview\b/u);
  });

  // Audit settings-17 (Josh, 13 Oct 2026): one hold length, the Pull time limit (D-81, was Pull hold). No second Preview timer.
  it("keeps one bed hold rule: Pull time limit, with no separate Bed hold expires row", () => {
    renderSettings();
    expect(screen.getByText("Pull time limit")).toBeInTheDocument();
    expect(screen.queryByText("Bed hold expires")).not.toBeInTheDocument();
    expect(SETTINGS_SEARCH_ENTRIES.some((entry) => entry.label === "Bed hold expires")).toBe(false);
  });

  it("wires Row density: Compact sets dense rows on the page and Comfortable clears them", () => {
    renderSettings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-display"));
    const row = screen.getByTestId("ward-settings-density");
    fireEvent.click(within(row).getByRole("radio", { name: "Compact" }));
    expect(within(row).getByRole("radio", { name: "Compact" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(row).getByRole("radio", { name: "Comfortable" }));
    expect(within(row).getByRole("radio", { name: "Comfortable" })).toHaveAttribute("aria-checked", "true");
    window.localStorage.removeItem("ward-flow-row-density");
  });

  it("shows no build notes: no 'Fixed in code', 'Read by' or 'Needs Save'", () => {
    renderSettings();
    const text = screen.getByRole("main").textContent ?? "";
    expect(text).not.toMatch(/Fixed in code|Read by|Needs Save/u);
  });

  it("keeps Mental Health Act section numbers and statutory claims out of the find index", () => {
    expect(SETTINGS_SEARCH_ENTRIES.length).toBeGreaterThan(0);
    for (const entry of SETTINGS_SEARCH_ENTRIES) {
      expect(`${entry.label} ${entry.keywords}`).not.toMatch(FORBIDDEN_CLAIM);
      expect(`${entry.label} ${entry.keywords}`).not.toMatch(/\bs\d{2}\b/i);
    }
  });
});

/**
 * Task 9 of the audit-wiring plan, 2026-09-16: the mirror of the suite above. Where Preview
 * controls must say they do nothing, these three must say — and prove — that they do.
 */
describe("settings screen — the three controls Task 9 actually wired", () => {
  // v10: each wired rule is one stepper (no slider), named by what it sets.
  const WIRED_STEPPERS = ["ED access target", "Pull time limit", "Parallel referral enquiry limit"];

  it("are not aria-disabled", () => {
    renderSettings();
    // An earlier case leaves another tab in the address; the rules live on Rules.
    for (const name of WIRED_STEPPERS) {
      const control = screen.getByRole("spinbutton", { name });
      expect(control).not.toHaveAttribute("aria-disabled");
    }
  });

  it("changing the ED access target stepper dispatches nothing until Save is pressed", () => {
    function Probe() {
      const { configuration } = useWardFlow();
      return <span data-testid="probe-ed-target">{configuration.edAccessTargetMinutes}</span>;
    }
    render(
      <ToastProvider>
        <WardFlowProvider>
          <SettingsScreen />
          <Probe />
        </WardFlowProvider>
      </ToastProvider>,
    );

    const before = screen.getByTestId("probe-ed-target").textContent;
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "ED access target" }), { key: "Home" });
    expect(screen.getByTestId("probe-ed-target").textContent).toBe(before);

    fireEvent.click(screen.getByRole("button", { name: /^Save \d+ changes?$/ }));

    // Save opens a review first (Settings round 3); its Save change button saves.

    fireEvent.click(screen.getByRole("button", { name: /^Save changes?$/ }));
    expect(screen.getByTestId("probe-ed-target").textContent).toBe("720");
  });
});

/**
 * D-72 (build or delete each unfinished control, defaulting to delete): the Preview settings that
 * used to show only in a local development build were deleted. Each case renders the screen as a
 * named build (`NEXT_PUBLIC_WARD_ENVIRONMENT`), a development build included, so none of them can
 * come back behind the build switch.
 */
describe("settings screen: deleted Preview controls stay out of every build", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // The Preview rows the find index used to name.
  const DELETED_TARGETS = [
    "surge-ends",
    "occupancy",
    "tier-one",
    "ward-silent",
    "flash",
    "buzz-again",
    "quiet-hours",
    "shift-summary",
    "snooze",
    "notifications",
    "live-lists",
    "timer-seconds",
    "wallboard",
    "text-size",
    "touch",
    "initials",
    "lock-idle",
    "clear-on-close",
    "opens-on",
    "my-shift",
    "covering",
    "handover-sections",
    "handover-reminder",
    "handover-open",
  ];
  // Cards whose every row was Preview: Live data and boards, Notifications, Privacy, Handover, More thresholds.
  const DELETED_CARDS = ["live-title", "notify-title", "privacy-title", "handover-title", "more-title"];

  function settingTargets(): Set<string> {
    const main = screen.getByRole("main");
    return new Set(
      Array.from(main.querySelectorAll<HTMLElement>("[data-setting]")).map((el) => el.dataset.setting ?? ""),
    );
  }

  it.each(["production", "demo", "development"] as const)("a %s build renders no Preview row, card or tag", (build) => {
    vi.stubEnv("NEXT_PUBLIC_WARD_ENVIRONMENT", build);
    renderSettings();
    const main = screen.getByRole("main");
    const targets = settingTargets();

    expect(DELETED_TARGETS.filter((id) => targets.has(id))).toEqual([]);
    expect(DELETED_CARDS.filter((id) => main.querySelector(`#${id}`))).toEqual([]);
    expect(main.textContent).not.toContain(NOT_WIRED);
    expect(main.textContent).not.toMatch(/\bPreview\b/);

    // Wired settings stay, so the absences above are not a blank screen.
    for (const id of ["buzz", "theme", "decision-targets", "role", "pull-hold"]) {
      expect(targets.has(id), `wired setting "${id}" is missing`).toBe(true);
    }
  });

  it("find a setting offers no deleted row, and every result it offers is on screen", () => {
    expect(SETTINGS_SEARCH_ENTRIES.filter((entry) => DELETED_TARGETS.includes(entry.id))).toEqual([]);
    // Item 20 (9 Nov 2026): quiet hours came back as a wired row on this device's alerts.
    expect(findSettings("quiet hours").map((entry) => entry.id)).toEqual(["alerts-quiet-hours"]);
    expect(findSettings("surge ends")).toEqual([]);
    expect(findSettings("handover").map((entry) => entry.id)).toEqual([]);

    renderSettings();
    const targets = settingTargets();
    // Settings by role (Josh, 3 Nov 2026, ST1): Find a setting offers only the rows in this desk's
    // sections (the coordinator on the demo site), and never the ones Help now owns.
    const sections = ["rules", "alerts", "display", "you", "demo"] as const;
    const offered = SETTINGS_SEARCH_ENTRIES.flatMap((entry) =>
      findRedesignSettings(entry.label, sections, SETTINGS_SEARCH_ENTRIES.length * 2, true).filter(
        (found) => found.id === entry.id,
      ),
    );
    expect(offered.length).toBeGreaterThan(0);
    for (const helpRow of ["help", "help-screen", "tour", "shortcuts"]) {
      expect(
        offered.some((entry) => entry.id === helpRow),
        helpRow,
      ).toBe(false);
    }
    // D-91: Go to a desk is an action, not a row. Choosing it opens the desk drawer (the case below).
    const rows = offered.filter((entry) => entry.id !== "go-to-desk");
    expect(rows.filter((entry) => !targets.has(entry.id)).map((entry) => entry.id)).toEqual([]);
  });

  it.each(["production", "development"] as const)(
    "the desk drawer offers no desk that has no screen yet (%s)",
    (build) => {
      vi.stubEnv("NEXT_PUBLIC_WARD_ENVIRONMENT", build);
      // A27 (26 Nov 2026): the person button holds the one door to Go to a desk, so Find a setting no
      // longer offers a second one; the drawer is mounted here as that button opens it.
      renderSettings();
      fireEvent.change(screen.getByRole("combobox", { name: "Find a setting" }), {
        target: { value: "workstation" },
      });
      expect(screen.queryByRole("option", { name: /Try another desk \(demo\)/ })).toBeNull();
      cleanup();
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <OperatorSwitcherModal isOpen onClose={() => {}} />
        </WardFlowProvider>,
      );
      const drawer = screen.getByRole("dialog", { name: "Go to a desk" });
      expect(within(drawer).queryByRole("button", { name: /Bed manager/ })).toBeNull();
      expect(within(drawer).queryByRole("button", { name: /Executive/ })).toBeNull();
    },
  );
});
