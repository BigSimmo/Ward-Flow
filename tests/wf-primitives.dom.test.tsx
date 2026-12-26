/** @vitest-environment jsdom */

import { readFileSync } from "node:fs";
import { createRef, useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MoreHorizontal } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import { publishLiveRefresh } from "@/components/wf/live";
import {
  BarList,
  Button,
  Card,
  Checkbox,
  Donut,
  Drawer,
  Hero,
  LiveChip,
  Menu,
  type MenuItem,
  Popover,
  Segmented,
  Stepper,
  Switch,
  StatusGlyph,
  Dot,
  Tabs,
  Timer,
  clk,
  dur,
  durMinutes,
  type ChoiceItem,
  type WfTone,
} from "@/components/wf";
import { guessPhoneFromUserAgent, guessTabletFromRequest, guessTabletFromUserAgent } from "@/components/wf/phone-guess";

describe("status glyph rendering contract", () => {
  it("keeps the six decorative shapes identical when the tone changes", () => {
    const tones: WfTone[] = ["danger", "warning", "success", "info", "neutral", "closed"];
    const view = render(<StatusGlyph tone="danger" size={16} className="contract-glyph" />);
    const output = tones.map((tone) => {
      view.rerender(<StatusGlyph tone={tone} size={16} className="contract-glyph" />);
      const svg = view.container.querySelector("svg")!;
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("focusable", "false");
      expect(svg).toHaveAttribute("width", "16");
      expect(svg).toHaveClass("contract-glyph");
      return { tone, shape: svg.innerHTML };
    });
    expect(output).toMatchInlineSnapshot(`
      [
        {
          "shape": "<path d="M4.13 1.4a1 1 0 0 1 1.74 0l3.6 6.3a1 1 0 0 1-.87 1.5H1.4a1 1 0 0 1-.87-1.5ZM4.45 4.1a.55.55 0 0 1 1.1 0v1.9a.55.55 0 0 1-1.1 0ZM5 6.75a.62.62 0 1 0 0 1.24.62.62 0 1 0 0-1.24Z" fill="currentColor" fill-rule="evenodd"></path>",
          "tone": "danger",
        },
        {
          "shape": "<circle cx="5" cy="5" r="4" fill="currentColor"></circle>",
          "tone": "warning",
        },
        {
          "shape": "<path d="M1.4 5.4 3.9 7.8 8.6 2.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>",
          "tone": "success",
        },
        {
          "shape": "<rect x="0.6" y="2.9" width="8.8" height="4.2" rx="2.1" fill="currentColor"></rect>",
          "tone": "info",
        },
        {
          "shape": "<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.5"></circle>",
          "tone": "neutral",
        },
        {
          "shape": "<path d="M2 2 8 8M8 2 2 8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"></path>",
          "tone": "closed",
        },
      ]
    `);
    view.rerender(<Dot tone="info" className="contract-dot" />);
    expect(view.container.querySelector("svg")).toHaveAttribute("width", "8");
    expect(view.container.querySelector("svg")).toHaveClass("contract-dot");
  });

  it("leaves an unrecognised tone empty", () => {
    const view = render(<StatusGlyph tone={"unrecognised" as WfTone} />);
    expect(view.container.querySelector("svg")!.childElementCount).toBe(0);
  });
});

const MIN = 60_000;

describe("v6 time formats", () => {
  it("formats durations with units and no colon", () => {
    expect(dur(43_000)).toBe("43 s");
    expect(dur(5 * MIN + 3_000)).toBe("5 min 03 s");
    expect(dur(52 * MIN)).toBe("52 min");
    // A whole hour is the plain age (v10 wardanswer content rule): "7h", never "7 h 00 min".
    expect(dur(7 * 60 * MIN)).toBe("7 h");
    expect(dur(7 * 60 * MIN + 5 * MIN)).toBe("7 h 05 min");
    expect(dur(26 * 60 * MIN)).toBe("1 d 2 h");
    // RC 2.5 (F-35): a negative length keeps its sign, as splitDuration does, never its bare size.
    expect(dur(-18 * MIN)).toBe("-18 min");
    expect(durMinutes(257)).toBe("4 h 17 min");
  });

  it("formats clock time as am/pm in Perth time (item 13, Josh, 14 Nov 2026)", () => {
    // Explicit +08:00 instants: clk reads Perth wall time whatever zone the test machine is in (F-22).
    expect(clk(new Date("2026-10-07T09:05:00+08:00"))).toBe("9:05 am");
    expect(clk(new Date("2026-10-07T22:42:00+08:00").getTime())).toBe("10:42 pm");
  });
});

describe("Button", () => {
  it("keeps a disabled reason reachable: aria-disabled, described by the visible reason, click ignored", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="sec" disabledReason="Needs an accepted bed" onClick={onClick}>
        Book transport
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Book transport" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription("Needs an accepted bed");
    expect(screen.getByText("Needs an accepted bed")).toBeVisible();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("marks loading with aria-busy and names icon-only buttons", () => {
    render(
      <>
        <Button variant="pri" loading>
          Accept
        </Button>
        <Button iconOnly icon={MoreHorizontal} aria-label="More actions" onClick={() => {}} />
      </>,
    );
    expect(screen.getByRole("button", { name: "Accept" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "More actions" })).toBeInTheDocument();
  });
});

describe("Tabs", () => {
  function Harness() {
    const items: ChoiceItem<"now" | "history" | "documents">[] = [
      { id: "now", label: "Now", count: 3 },
      { id: "history", label: "History" },
      { id: "documents", label: "Documents" },
    ];
    const [value, setValue] = useState<"now" | "history" | "documents">("now");
    return <Tabs items={items} value={value} onChange={setValue} label="Patient views" />;
  }

  it("moves selection and focus with arrow keys, Home and End, using a roving tabindex", async () => {
    render(<Harness />);
    const now = screen.getByRole("tab", { name: /Now/ });
    expect(screen.getByRole("tablist", { name: "Patient views" })).toBeInTheDocument();
    expect(now).toHaveAttribute("aria-selected", "true");
    expect(now).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute("tabindex", "-1");

    now.focus();
    await userEvent.keyboard("{ArrowRight}");
    const history = screen.getByRole("tab", { name: "History" });
    expect(history).toHaveAttribute("aria-selected", "true");
    expect(history).toHaveFocus();

    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Documents" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Now/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Documents" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("Segmented", () => {
  it("is a radiogroup with aria-checked and arrow-key selection", async () => {
    function Harness() {
      const [value, setValue] = useState("clinical");
      return (
        <Segmented
          label="Escort"
          value={value}
          onChange={setValue}
          items={[
            { id: "clinical", label: "Clinical" },
            { id: "ward", label: "Ward" },
            { id: "none", label: "None" },
          ]}
        />
      );
    }
    render(<Harness />);
    const clinical = screen.getByRole("radio", { name: "Clinical" });
    expect(screen.getByRole("radiogroup", { name: "Escort" })).toBeInTheDocument();
    expect(clinical).toHaveAttribute("aria-checked", "true");
    clinical.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Ward" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Ward" })).toHaveFocus();
  });
});

describe("Switch", () => {
  it("uses role switch with aria-checked and a visible On or Off word", async () => {
    function Harness() {
      const [on, setOn] = useState(false);
      return <Switch checked={on} onCheckedChange={setOn} label="Alert me when a bed opens" />;
    }
    render(<Harness />);
    const control = screen.getByRole("switch", { name: "Alert me when a bed opens" });
    expect(control).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Off")).toBeInTheDocument();
    await userEvent.click(control);
    expect(control).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("On")).toBeInTheDocument();
  });
});

describe("Stepper", () => {
  it("exposes a spinbutton with min, max, now and valuetext, and named buttons", async () => {
    function Harness() {
      const [value, setValue] = useState(2);
      return <Stepper value={value} onChange={setValue} min={0} max={4} noun="escorts" />;
    }
    render(<Harness />);
    const spin = screen.getByRole("spinbutton", { name: "Escorts" });
    expect(spin).toHaveAttribute("aria-valuenow", "2");
    expect(spin).toHaveAttribute("aria-valuemax", "4");
    expect(spin).toHaveAttribute("aria-valuetext", "2 escorts");
    await userEvent.click(screen.getByRole("button", { name: "Increase escorts" }));
    expect(spin).toHaveAttribute("aria-valuenow", "3");
    spin.focus();
    await userEvent.keyboard("{End}");
    expect(spin).toHaveAttribute("aria-valuenow", "4");
    expect(screen.getByRole("button", { name: "Increase escorts" })).toHaveAttribute("aria-disabled", "true");
  });

  it("with parse, takes a typed value inside its bounds and puts the shown value back otherwise", async () => {
    function Harness() {
      const [value, setValue] = useState(2);
      return (
        <Stepper
          value={value}
          onChange={setValue}
          min={1}
          max={4}
          noun="escorts"
          display={`${value} escorts`}
          parse={(text) => (/^\d+$/u.test(text.trim()) ? Number(text.trim()) : null)}
        />
      );
    }
    render(<Harness />);
    const spin = screen.getByRole("spinbutton", { name: "Escorts" });
    expect(spin).toHaveValue("2 escorts");
    await userEvent.clear(spin);
    await userEvent.type(spin, "3{Enter}");
    expect(spin).toHaveAttribute("aria-valuenow", "3");
    expect(spin).toHaveValue("3 escorts");
    // Outside the bounds: nothing changes.
    await userEvent.clear(spin);
    await userEvent.type(spin, "9{Enter}");
    expect(spin).toHaveAttribute("aria-valuenow", "3");
    expect(spin).toHaveValue("3 escorts");
    // Words it cannot read, left by Tab: the shown value comes back.
    await userEvent.clear(spin);
    await userEvent.type(spin, "lots");
    await userEvent.tab();
    expect(spin).toHaveValue("3 escorts");
    // Up still steps.
    spin.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(spin).toHaveAttribute("aria-valuenow", "4");
  });
});

describe("Timer", () => {
  it("uses role timer with no aria-live, a direction word, and a threshold word while the value stays plain", () => {
    const now = new Date(2026, 9, 7, 10, 42).getTime();
    render(
      <>
        <Timer at={now - (118 * MIN + 30_000)} now={now} direction="waiting" />
        <Timer
          at={now - 5 * 60 * MIN}
          now={now}
          direction="waiting"
          thresholds={{ dueSoon: 2 * 60 * MIN, overdue: 4 * 60 * MIN }}
        />
        <Timer at={now + 257 * MIN} now={now} direction="in" />
      </>,
    );
    const timers = screen.getAllByRole("timer");
    expect(timers).toHaveLength(3);
    for (const timer of timers) expect(timer).not.toHaveAttribute("aria-live");
    expect(timers[0]).toHaveTextContent("1 h 58 minwaiting");
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(timers[1]).toHaveTextContent("5 h");
    expect(timers[1]).not.toHaveTextContent("00 min");
    expect(timers[2]).toHaveTextContent("in4 h 17 min");
  });

  it("shows seconds only under 10 minutes", () => {
    const now = Date.now();
    render(<Timer at={now - (4 * MIN + 29_000)} now={now} direction="left" />);
    expect(screen.getByRole("timer")).toHaveTextContent("4 min 29 s");
  });
});

describe("LiveChip", () => {
  it("announces state, not the ticking age, and offers a named pause control", async () => {
    const onTogglePause = vi.fn();
    const { rerender } = render(<LiveChip state="live" age="1s" onTogglePause={onTogglePause} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^Demo$/);
    // F-19 (WCAG 2.5.3): the name starts with the pill's own words. M8: on tablet and desktop the
    // pill shows no age, because the top bar owns time.
    expect(screen.getByRole("button", { name: /pause demo updates$/ })).toHaveAccessibleName(
      "Demo, pause demo updates",
    );
    await userEvent.click(screen.getByRole("button", { name: /pause demo updates$/ }));
    expect(onTogglePause).toHaveBeenCalledOnce();
    rerender(<LiveChip state="paused" onTogglePause={onTogglePause} />);
    expect(screen.getByRole("button", { name: /^Paused since .*, pause demo updates$/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    rerender(<LiveChip state="stale" asAt={new Date("2026-10-07T10:26:00+08:00")} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^Not updating since 10:26 am$/);
  });

  // M8 (Josh, 3 Nov 2026): "One clock in the top bar. Stale is said in words, and phones and TVs keep
  // a freshness line."
  it("shows nothing on tablet and desktop while live, keeps the phone's freshness line, and says stale and offline in words", () => {
    const { container, rerender } = render(<LiveChip state="live" age="10:42" onHero />);
    // Desktop: audit three #50 (28 Nov 2026) keeps the Demo pill on a hero at every size, but it shows no
    // age or clock; the status line stays for screen readers.
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^Demo$/);
    expect(container).not.toHaveTextContent("10:42");
    expect(screen.getByRole("status")).toHaveTextContent(/^Demo$/);
    rerender(<LiveChip state="stale" asAt={new Date("2026-10-07T10:26:00+08:00")} onHero />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent("Not updating since 10:26");
    rerender(<LiveChip state="offline" onHero />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^Offline$/);
    rerender(<LiveChip state="paused" onHero />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^Paused since \d{1,2}:\d{2} (am|pm)$/);

    // Phone: the chip keeps "Demo 10:42".
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === "(max-width: 46.4375rem)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      const phone = render(<LiveChip state="live" age="10:42" onHero />);
      expect(phone.container.querySelector('[aria-hidden="true"]')).toHaveTextContent("Demo 10:42");
    } finally {
      window.matchMedia = original;
    }
  });

  it("reads Stale while the shared refresh is failing or older than allowed (Audit 1, CS-13)", () => {
    const receivedAt = new Date("2026-10-07T10:26:00+08:00").getTime();
    try {
      act(() => publishLiveRefresh({ unavailable: true, receivedAt }));
      const { rerender } = render(<LiveChip state="live" />);
      expect(screen.getByRole("status")).toHaveTextContent(/^Not updating since 10:26 am$/);
      act(() => publishLiveRefresh({ unavailable: false, receivedAt, staleAfterMs: 6000 }));
      rerender(<LiveChip state="live" />);
      expect(screen.getByRole("status")).toHaveTextContent(/^Not updating since 10:26 am$/);
      act(() => publishLiveRefresh({ unavailable: false, receivedAt: Date.now(), staleAfterMs: 60 * 60_000 }));
      rerender(<LiveChip state="live" />);
      expect(screen.getByRole("status")).toHaveTextContent(/^Synthetic data only, not approved for clinical use$/);
    } finally {
      act(() => publishLiveRefresh(undefined));
    }
  });

  it("turns Stale at the refresh deadline, not on the next minute, when a refresh hangs", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      vi.setSystemTime(new Date("2026-10-07T10:26:00+08:00"));
      act(() => publishLiveRefresh({ unavailable: false, receivedAt: Date.now(), staleAfterMs: 6000 }));
      render(<LiveChip state="live" />);
      expect(screen.getByRole("status")).toHaveTextContent(/^Synthetic data only, not approved for clinical use$/);
      act(() => vi.advanceTimersByTime(7000));
      expect(screen.getByRole("status")).toHaveTextContent(/^Not updating since 10:26 am$/);
    } finally {
      act(() => publishLiveRefresh(undefined));
      vi.useRealTimers();
    }
  });
});

describe("Donut", () => {
  it("draws no arc at 0% and a closed ring only at 100%", () => {
    const arcs = (value: number) => {
      const { container, unmount } = render(<Donut value={value} label="Occupancy" />);
      const circles = Array.from(container.querySelectorAll("circle"));
      unmount();
      return circles;
    };
    expect(arcs(0)).toHaveLength(1);
    expect(arcs(Number.NaN)).toHaveLength(1);
    // v9: butt caps throughout, so the arc ends exactly at its value and 97% still shows a gap.
    const dash = (circle: Element) => (circle.getAttribute("stroke-dasharray") ?? "").split(" ").map(Number);
    const nearlyFull = arcs(0.97)[1];
    expect(nearlyFull.getAttribute("stroke-linecap")).toBe("butt");
    const [nearlyDash, nearlyGap] = dash(nearlyFull);
    expect(nearlyDash).toBeLessThan(nearlyGap);
    const full = arcs(1)[1];
    expect(full.getAttribute("stroke-linecap")).toBe("butt");
    const [fullDash, fullGap] = dash(full);
    expect(fullDash).toBeCloseTo(fullGap);
  });
});

describe("Menu", () => {
  it("opens from the trigger with ArrowDown, moves with arrows, and Escape returns focus", async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        label="Referral options"
        items={[
          { id: "ed", label: "From an ED", onSelect },
          { id: "community", label: "From community", onSelect },
        ]}
        trigger={(props) => (
          <button {...props} type="button">
            Options
          </button>
        )}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Options" });
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menu", { name: "Referral options" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "From an ED" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "From community" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    await act(async () => {});
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("Checkbox", () => {
  it("forwards its ref and still sets the mixed state", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Checkbox ref={ref} label="Select all" indeterminate />);
    const box = screen.getByRole("checkbox", { name: "Select all" });
    expect(ref.current).toBe(box);
    expect((box as HTMLInputElement).indeterminate).toBe(true);
  });
});

describe("Refs", () => {
  it("forwards a ref to the real button and to the card element, whatever `as` is", () => {
    const buttonRef = createRef<HTMLButtonElement>();
    const cardRef = createRef<HTMLElement>();
    render(
      <Card as="article" ref={cardRef} aria-label="Bed map">
        <Button ref={buttonRef}>Accept</Button>
      </Card>,
    );
    expect(buttonRef.current).toBe(screen.getByRole("button", { name: "Accept" }));
    expect(cardRef.current).toBe(screen.getByRole("article", { name: "Bed map" }));
  });
});

describe("Hero", () => {
  it("passes a test id onto the hero section itself", () => {
    render(<Hero title="26 beds ready" testId="ward-capacity-hero" level={1} />);
    const hero = screen.getByTestId("ward-capacity-hero");
    expect(hero.tagName).toBe("SECTION");
    expect(hero).toHaveAccessibleName("26 beds ready");
  });
});

describe("Menu checkable items", () => {
  function Harness() {
    const [shown, setShown] = useState<string[]>(["ready"]);
    const [sort, setSort] = useState<"waiting" | "tier">("waiting");
    const toggle = (id: string) =>
      setShown((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
    const items: MenuItem[] = [
      { kind: "heading", id: "h-show", label: "Show" },
      { id: "ready", label: "Ready beds", checked: shown.includes("ready"), onSelect: () => toggle("ready") },
      { id: "held", label: "Held beds", checked: shown.includes("held"), onSelect: () => toggle("held") },
      { kind: "separator", id: "sep" },
      {
        id: "waiting",
        label: "Sort by waiting",
        checkable: "radio",
        checked: sort === "waiting",
        onSelect: () => setSort("waiting"),
      },
      {
        id: "tier",
        label: "Sort by tier",
        checkable: "radio",
        checked: sort === "tier",
        onSelect: () => setSort("tier"),
      },
    ];
    return (
      <Menu
        label="View options"
        items={items}
        trigger={(props) => (
          <button {...props} type="button">
            View
          </button>
        )}
      />
    );
  }

  it("exposes menuitemcheckbox and menuitemradio with aria-checked; checkboxes stay open, radios close", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    const ready = screen.getByRole("menuitemcheckbox", { name: "Ready beds" });
    const held = screen.getByRole("menuitemcheckbox", { name: "Held beds" });
    expect(ready).toHaveAttribute("aria-checked", "true");
    expect(held).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menuitemradio", { name: "Sort by waiting" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(held);
    expect(screen.getByRole("menu", { name: "View options" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemcheckbox", { name: "Held beds" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("menuitemradio", { name: "Sort by tier" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByRole("menuitemradio", { name: "Sort by tier" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Sort by waiting" })).toHaveAttribute("aria-checked", "false");
  });

  it("names a heading's items as a group, so screen readers announce the heading", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    const group = screen.getByRole("group", { name: "Show" });
    expect(
      within(group)
        .getAllByRole("menuitemcheckbox")
        .map((item) => item.textContent),
    ).toEqual(["Ready beds", "Held beds"]);
    expect(within(group).queryByRole("menuitemradio")).toBeNull();
  });

  it("closes on Tab with focus parked on the trigger", async () => {
    render(
      <>
        <button type="button">Before</button>
        <Harness />
        <button type="button">After</button>
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.tab({ shift: true });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View" })).toHaveFocus();
  });

  it("keeps plain items as menuitem with no aria-checked", async () => {
    render(
      <Menu
        label="Card actions"
        items={[{ id: "open", label: "Open ward", onSelect: () => {} }]}
        trigger={(props) => (
          <button {...props} type="button">
            Actions
          </button>
        )}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("menuitem", { name: "Open ward" })).not.toHaveAttribute("aria-checked");
  });
});

describe("Drawer", () => {
  it("keeps Tab inside the shared sheet in both directions, and Escape closes it", async () => {
    // jsdom has no layout; the shared trap only cycles through controls that have client rects.
    const rects = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue({
      length: 1,
      item: () => null,
      [Symbol.iterator]: function* () {
        yield {} as DOMRect;
      },
    } as DOMRectList);
    const onClose = vi.fn();
    try {
      render(
        <>
          <button type="button">Outside</button>
          <Drawer open onClose={onClose} title="Tasks" portal>
            <button type="button">First task</button>
            <button type="button">Last task</button>
          </Drawer>
        </>,
      );
      const dialog = screen.getByRole("dialog", { name: "Tasks" });
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

      const last = screen.getByRole("button", { name: "Last task" });
      last.focus();
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
      });
      // Tab from the last control wraps to the first one inside, never out to the page.
      const wrapped = document.activeElement as HTMLElement;
      expect(dialog.contains(wrapped)).toBe(true);
      expect(wrapped).not.toBe(last);

      act(() => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }),
        );
      });
      expect(document.activeElement).toBe(last);

      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      expect(onClose).toHaveBeenCalledOnce();
    } finally {
      rects.mockRestore();
    }
  });
});

describe("BarList", () => {
  it("folds zero rows under one foot line that opens them (V4-7)", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <BarList
        label="Declines by reason"
        foldEmpty="reasons"
        rows={[
          { id: "a", label: "No bed", value: 2 },
          { id: "b", label: "Age band", value: 0 },
          { id: "c", label: "Sex mix", value: 0 },
          { id: "d", label: "Withheld", value: 0, valueText: "fewer than 5" },
        ]}
      />,
    );
    const foot = screen.getByRole("button", { name: "Other reasons: none recorded (2)" });
    expect(foot).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelectorAll("[hidden]")).toHaveLength(2);
    await user.click(foot);
    expect(screen.getByRole("button", { name: "Hide the 2 with none" })).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelectorAll("[hidden]")).toHaveLength(0);
  });

  it("ends an auto-scaled axis at or past the largest value, so 7 and 6 are not drawn level", () => {
    const { container } = render(
      <BarList
        label="Declines by reason"
        axis
        rows={[
          { id: "a", label: "No bed", value: 7 },
          { id: "b", label: "Acuity", value: 6 },
          { id: "c", label: "Gender", value: 0 },
        ]}
      />,
    );
    const widths = Array.from(container.querySelectorAll<HTMLElement>("[style*='width']")).map(
      (node) => node.style.width,
    );
    expect(widths).toEqual(["87.5%", "75%"]);
    expect(screen.getByText("none")).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();
  });

  it("draws at most four gridlines, zero being the bars' own baseline", () => {
    const { container } = render(<BarList label="Waiting" axis rows={[{ id: "a", label: "Ward 1", value: 8 }]} />);
    const lefts = Array.from(container.querySelectorAll<HTMLElement>("[style*='left']")).map((node) => node.style.left);
    // Five tick labels (0 to 8) plus four gridlines (2 to 8); only the zero label sits at 0%.
    expect(lefts).toHaveLength(9);
    expect(lefts.filter((left) => left === "0%")).toHaveLength(1);
  });
});

describe("Kit CSS", () => {
  const css = (name: string) => readFileSync(`src/components/wf/${name}`, "utf8");
  const block = (source: string, selector: string) => {
    const start = source.indexOf(`${selector} {`);
    expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
    return source.slice(start, source.indexOf("}", start));
  };
  const phone = (source: string) => source.slice(source.indexOf("@media (max-width: 46.4375rem)"));

  it("anchors the Timer's absolutely positioned screen-reader words on its root", () => {
    expect(block(css("live.module.css"), ".timer")).toMatch(/position:\s*relative/);
  });

  it("keeps the 48px tap floor on a phone: segmented options lift, buttons use an invisible cover", () => {
    const button = css("button.module.css");
    const choice = css("choice.module.css");
    expect(button).toContain("@media (max-width: 46.4375rem)");
    expect(choice).toContain("@media (max-width: 46.4375rem)");
    // Kit standard (Josh, 31 Oct 2026: no 48px controls): a phone button shows at 40px and its
    // invisible cover reaches 48px (5px above and below, from inside the 1px border). Q295 (2 Nov 2026): a small one is drawn at
    // 40px too, so it has no phone rule of its own that would draw it smaller.
    expect(block(phone(button), ".b:not([data-placement-action])")).toContain("height: 40px");
    expect(block(phone(button), ".b:not([data-placement-action])")).toContain("min-height: 40px");
    expect(block(phone(button), ".b:not([data-placement-action])::after")).toContain("inset: -5px 0");
    expect(phone(button)).not.toContain(".sm:not([data-placement-action])");
    // Placement decisions keep their full-size button, 48px on phones: the one exception (Josh, 31 Oct, 10:34).
    expect(block(button, ".b[data-placement-action]")).toContain("min-height: var(--wf-h-md)");
    expect(phone(choice)).toMatch(/\.segItem,\s*\.trk \.segItem \{\s*min-height: var\(--spacing-tap, 3rem\)/);
  });

  it("gives segmented options a visible focus ring from the focus token", () => {
    expect(block(css("choice.module.css"), ".segItem:focus-visible")).toContain("var(--wf-focus-ring)");
  });
});

describe("Popover", () => {
  it("closes on Escape and returns focus to the trigger, and closes on Tab out without stealing focus", async () => {
    render(
      <div>
        <Popover
          label="Ward profile"
          trigger={(props) => (
            <button {...props} type="button">
              Open profile
            </button>
          )}
        >
          {(close) => (
            <div>
              <button type="button" onClick={() => close()}>
                In-place action
              </button>
              <a
                href="#ward"
                onClick={(event) => {
                  event.preventDefault();
                  close({ restoreFocus: false });
                }}
              >
                Enter ward
              </a>
            </div>
          )}
        </Popover>
        <button type="button">Next page control</button>
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "Open profile" });
    await userEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Ward profile" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "In-place action" })).toHaveFocus();

    // Escape closes and returns focus to trigger
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Ward profile" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // Reopen via ArrowDown on trigger, then Tab past the last control inside
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("dialog", { name: "Ward profile" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Enter ward" });
    link.focus();
    await userEvent.keyboard("{Tab}");
    expect(screen.queryByRole("dialog", { name: "Ward profile" })).not.toBeInTheDocument();
    // Focus carries on to the next control, not back to the trigger.
    expect(screen.getByRole("button", { name: "Next page control" })).toHaveFocus();

    // Reopen and click navigation link with restoreFocus: false -> does not pull focus back to trigger
    await userEvent.click(trigger);
    const navLink = screen.getByRole("link", { name: "Enter ward" });
    navLink.focus();
    await userEvent.click(navLink);
    expect(screen.queryByRole("dialog", { name: "Ward profile" })).not.toBeInTheDocument();
    expect(trigger).not.toHaveFocus();
  });
});

describe("phone and tablet user-agent guess", () => {
  it("distinguishes phones, tablets and desktop user agents", () => {
    const iphoneUa = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
    const ipadUa = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
    const androidTabletUa =
      "Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36";
    const desktopUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36";

    expect(guessPhoneFromUserAgent(iphoneUa)).toBe(true);
    expect(guessTabletFromUserAgent(iphoneUa)).toBe(false);

    expect(guessPhoneFromUserAgent(ipadUa)).toBe(false);
    expect(guessTabletFromUserAgent(ipadUa)).toBe(true);
    expect(guessTabletFromRequest(ipadUa, "?0")).toBe(true);
    expect(guessTabletFromRequest(ipadUa, "?1")).toBe(false);

    expect(guessPhoneFromUserAgent(androidTabletUa)).toBe(false);
    expect(guessTabletFromUserAgent(androidTabletUa)).toBe(true);

    expect(guessPhoneFromUserAgent(desktopUa)).toBe(false);
    expect(guessTabletFromUserAgent(desktopUa)).toBe(false);
  });
});
