import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { WardComingAndGoing, tomorrowLine } from "@/components/ward-management/ward/ward-coming-and-going";
import type { ComingRow } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { WardDeclineReasons, DECLINE_LOCK_LINE } from "@/components/ward-management/ward/ward-decline-reasons";
import { bedSquareFor, squareCounts } from "@/components/ward-management/ward/ward-every-bed-squares";
import { acceptedNeedsBedCount } from "@/components/ward-management/ward/ward-home-tab-props";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import type { WardTomorrowOutlook } from "@/components/ward-management/ward/ward-home-outlook";
import { WardScreen } from "@/components/ward-management/ward/ward-screen";
import { BED_RELEASE_BLOCKED_FIGURE_LABEL } from "@/components/ward-management/ward-derivations";
import { allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { WardScreenReferralsTab } from "@/components/ward-management/ward/ward-screen-referrals-tab";
import { ToastProvider, buttonClass } from "@/components/wf";
import { WardPhoneFind } from "@/components/ward-management/ward/ward-phone-find";

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/**
 * Wave 4 (D-191): Ward home's "Coming and going" part, the decline reasons as kit choice rows and the
 * bed squares' per-bed rule. Synthetic names only.
 */
const row = (over: Partial<ComingRow> & Pick<ComingRow, "key" | "name">): ComingRow => ({
  lines: ["Bed 08 · Held up · Awaiting accommodation"],
  tone: "danger",
  action: null,
  ...over,
});

const outlook: WardTomorrowOutlook = {
  until: 0,
  likely: -1,
  low: -1,
  high: 2,
  likelyOut: 0,
  unconfirmed: 0,
  notFlagged: 0,
  bookedIn: 1,
  flaggedTodayPlannedLater: 0,
};

function renderPart(over: Partial<Parameters<typeof WardComingAndGoing>[0]> = {}) {
  const props: Parameters<typeof WardComingAndGoing>[0] = {
    phone: false,
    updated: "Updated 10:42",
    arrivals: [
      row({ key: "m1", name: "Pellingworth, Keira", movementId: "m1", action: "pull", tone: "info" }),
      row({ key: "m2", name: "Marrowvale, Gianna", movementId: "m2", action: "confirm-arrival", hasPulledBed: true }),
    ],
    backFromLeave: [row({ key: "l1", name: "Daviecroft, Luke", bedNumber: 18, when: "15:42" })],
    referralsWaiting: 1,
    answeredToday: 3,
    referrals: <p>waiting referral</p>,
    needsALook: {
      rows: [row({ key: "h1", name: "Ferrowmoor, Alaric", bedNumber: 8, when: "14 Nov" })],
      heldUp: 1,
      pastDate: 0,
    },
    dischargesToday: [],
    lastFreed: "Bed 07 freed 07:42.",
    outlook,
    openReleases: 11,
    onPull: vi.fn(),
    onConfirmArrival: vi.fn(),
    onOpenArrival: vi.fn(),
    onOpenBed: vi.fn(),
    onOpenArrivals: vi.fn(),
    onOpenDischarges: vi.fn(),
    ...over,
  };
  render(<WardComingAndGoing {...props} />);
  return props;
}

describe("Coming and going (wave 4)", () => {
  it("adds up the Needs a look note when a held-up bed is also past its date (review FS-2)", () => {
    renderPart({
      needsALook: {
        rows: [row({ key: "h1", name: "Ferrowmoor, Alaric", bedNumber: 8, when: "14 Nov" })],
        heldUp: 2,
        pastDate: 3,
        heldUpPastDate: 1,
      },
    });
    expect(screen.getByRole("heading", { name: /Needs a look\s*now/u })).toHaveTextContent(
      "2 held up, 1 of them past date · 2 more past date",
    );
  });

  it("lists each group once with its count and window, names every row, and keeps one filled button", () => {
    const props = renderPart();
    const part = screen.getByTestId("ward-coming-and-going");
    // SA-19: the count is the ward header's figure, so this heading carries none.
    expect(within(part).getByRole("heading", { name: /^Arrivals\s*today/u })).toBeInTheDocument();
    // Gate r10: Due back from leave is its own group, a peer of Arrivals, so Arrivals counts arrivals only.
    expect(within(part).getByRole("heading", { name: /1 Due back from leave\s*any date/u })).toBeInTheDocument();
    expect(within(part).getByRole("heading", { name: /1 Referrals\s*now/u })).toHaveTextContent("3 answered today");
    expect(within(part).getByRole("heading", { name: /1 Needs a look\s*now/u })).toHaveTextContent(/now\s*1 held up$/u);
    // Audit three #23: a group at zero goes, as the hero and tabs already say it.
    expect(within(part).queryByRole("heading", { name: /Expected to leave/u })).toBeNull();
    expect(part).toHaveTextContent("Bed 07 freed 07:42.");
    expect(part).not.toHaveTextContent("None still due today.");
    expect(screen.getByTestId("ward-tomorrow-line")).toHaveTextContent("Tomorrow 1 short to 2 spare · From ward dates");
    expect(within(part).getByRole("button", { name: "All discharges · 11 open" })).toBeInTheDocument();

    const pull = within(part).getByRole("button", { name: "Pull the bed Pellingworth, Keira" });
    const confirm = within(part).getByRole("button", { name: "Check in Marrowvale, Gianna" });
    // One filled button per panel, desk-aware (main-ward-*): the ward desk's rows carry Confirm
    // arrival, so it is the filled one there; Pull the bed is outlined beside it.
    expect(pull.className).not.toBe(confirm.className);
    expect(
      within(part)
        .getAllByRole("button")
        .filter((button) => button.className === confirm.className),
    ).toHaveLength(1);
    fireEvent.click(pull);
    expect(props.onPull).toHaveBeenCalledWith(expect.objectContaining({ key: "m1" }));
    fireEvent.click(confirm);
    expect(props.onConfirmArrival).toHaveBeenCalledWith(expect.objectContaining({ key: "m2" }));
    fireEvent.click(within(part).getByRole("button", { name: "Ferrowmoor, Alaric" }));
    expect(props.onOpenBed).toHaveBeenCalledWith(8);
  });

  it("heads an absence on an order Absent without leave, apart from Not back from leave (D-561)", () => {
    renderPart({
      backFromLeave: [
        row({ key: "l1", name: "Order, Test", notBack: true, absentWithoutLeave: true, tone: "danger" }),
        row({ key: "l2", name: "Voluntary, Test", notBack: true, tone: "warning" }),
      ],
    });
    expect(screen.getByTestId("ward-coming-absent")).toHaveTextContent(/1 Absent without leave.*Order, Test/u);
    expect(screen.getByTestId("ward-coming-absent")).not.toHaveTextContent("Voluntary, Test");
    expect(screen.getByTestId("ward-coming-not-back")).toHaveTextContent(/1 Not back from leave.*Voluntary, Test/u);
  });

  it("fills Pull the bed on the coordinator's panel, where no row offers Confirm arrival", () => {
    renderPart({
      arrivals: [
        row({ key: "m1", name: "Pellingworth, Keira", movementId: "m1", action: "pull", tone: "info" }),
        row({ key: "m3", name: "Quenfold, Junia", movementId: "m3", action: "pull", tone: "info" }),
      ],
    });
    const first = screen.getByRole("button", { name: "Pull the bed Pellingworth, Keira" });
    const second = screen.getByRole("button", { name: "Pull the bed Quenfold, Junia" });
    expect(first.className).not.toBe(second.className);
  });

  it("keeps a just-pulled row with its inline Undo (the kit RowUndo)", () => {
    const run = vi.fn();
    // 10:46 am Perth (UTC+8); the board clock reads two minutes earlier.
    const until = new Date("2026-11-13T02:46:00Z");
    renderPart({ undoFor: (id) => (id === "m2" ? { until, now: until.getTime() - 120_000, run } : null) });
    const undo = screen.getByRole("button", { name: "Undo pull · until 10:46 am for Marrowvale, Gianna" });
    expect(undo).toHaveAttribute("data-wf-row-undo");
    expect(undo).toHaveTextContent(/^Undo pull · until 10:46 am for Marrowvale, Gianna$/u);
    fireEvent.click(undo);
    expect(run).toHaveBeenCalled();
  });

  it("drops the inline Undo once the board clock reaches the end of its window", () => {
    const until = new Date("2026-11-13T02:46:00Z");
    renderPart({ undoFor: (id) => (id === "m2" ? { until, now: until.getTime(), run: vi.fn() } : null) });
    expect(screen.queryByRole("button", { name: /^Undo pull/u })).toBeNull();
  });

  it("folds a long group after eight rows behind Show N more", () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      row({ key: `p${index}`, name: `Surname${index}, Given`, bedNumber: index + 1 }),
    );
    renderPart({ needsALook: { rows: many, heldUp: 12, pastDate: 0 } });
    const list = document.getElementById("ward-coming-look-rows")!;
    expect(within(list).getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show 4 more" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(12);
  });

  it("says nobody is expected today and counts the later-day arrivals with a way to All arrivals (review P4-4)", () => {
    const props = renderPart({ arrivals: [], backFromLeave: [], laterArrivals: 2 });
    const group = screen.getByRole("heading", { name: /^Arrivals\s*today/u }).closest("section")!;
    expect(group).toHaveTextContent("Nobody expected today.");
    expect(group).not.toHaveTextContent("Nobody is accepted, pulled or on the way.");
    expect(within(group).getByTestId("ward-coming-later")).toHaveTextContent("2 more on later days.");
    fireEvent.click(within(group).getByRole("button", { name: /^All arrivals/u }));
    expect(props.onOpenArrivals).toHaveBeenCalledTimes(1);
  });

  it("links an arrival's name to the person's record", () => {
    renderPart({
      arrivals: [
        {
          key: "M-1",
          movementId: "M-1",
          name: "Testperson, Alex",
          personHref: "/bedchart/people/x",
          action: null,
          lines: [],
          tone: "info",
        },
      ],
    });
    expect(screen.getByRole("link", { name: "Testperson, Alex" })).toHaveAttribute("href", "/bedchart/people/x");
  });

  it("shows no later-day line when everyone accepted is expected today", () => {
    renderPart({ laterArrivals: 0 });
    expect(screen.queryByTestId("ward-coming-later")).toBeNull();
  });

  it('words tomorrow as a free figure with no "likely" (D-191 revision, D-198)', () => {
    expect(tomorrowLine({ ...outlook, likely: 2, low: 0, high: 3 })).toBe(
      "2 spare · range 0 spare to 3 spare · From ward dates",
    );
    expect(tomorrowLine({ ...outlook, likely: 2, low: 0, high: 3 })).not.toMatch(/likely/);
  });
});

describe("decline reasons as choice rows (wave 4, notes 6)", () => {
  it("opens with nothing chosen and Confirm decline not yet, with its lock line", () => {
    const onReason = vi.fn();
    const { rerender } = render(
      <WardDeclineReasons movementId="m9" declineReason={undefined} onReason={onReason} onSubmit={vi.fn()} />,
    );
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThan(3);
    expect(radios.every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByText(DECLINE_LOCK_LINE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "No suitable bed" }));
    expect(onReason).toHaveBeenCalledWith("no_suitable_bed");
    rerender(
      <WardDeclineReasons movementId="m9" declineReason="no_suitable_bed" onReason={onReason} onSubmit={vi.fn()} />,
    );
    expect(screen.queryByText(DECLINE_LOCK_LINE)).toBeNull();
  });
});

describe("bed squares on Every bed (wave 4, notes 2)", () => {
  const bed = (over: Partial<BedItem>): BedItem => ({
    bedNumber: 1,
    bedLabel: "Bed 01",
    status: "occupied",
    statusText: "",
    ...over,
  });
  it("gives each bed one square: ready leaves out named and being-made-ready beds", () => {
    const squares = [
      bedSquareFor(bed({ status: "ready" }), false),
      bedSquareFor(bed({ status: "ready", preparing: true }), false),
      bedSquareFor(bed({ status: "ready", heldFor: "Someone" }), false),
      bedSquareFor(bed({ status: "occupied", admissionId: "a1" }), true),
      bedSquareFor(bed({ status: "occupied", blockReason: "Awaiting accommodation" }), true),
      bedSquareFor(bed({ status: "incoming" }), false),
      bedSquareFor(bed({ status: "closed" }), false),
    ];
    expect(squares).toEqual(["ready", "prep", "use", "free", "use", "use", "closed"]);
    expect(squareCounts(squares)).toEqual({ ready: 1, prep: 1, free: 1, use: 3, closed: 1 });
  });
});

describe("Checking words in the ward's checks card (UX review, D-270)", () => {
  it("lists held up and Obs not recorded (not past date) on the card that replaced the hero's Checking band", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreen unitId="rph-adult-secure" />
        </ToastProvider>
      </WardFlowProvider>,
    );
    const text = (screen.getByTestId("ward-checks-foot").textContent ?? "").replace(/\s+/gu, " ");
    expect(text).toContain(BED_RELEASE_BLOCKED_FIGURE_LABEL);
    // Audit V5-7 (13 Dec 2026): Past expected date left the counts; Needs a look names those beds.
    expect(text).not.toContain("Past expected date");
    expect(text).toMatch(/Obs not recorded, including pulled beds ?\d+/u);
    expect(screen.queryByTestId("ward-hero-checking")).toBeNull();
  });
});

describe("Ward home on a phone (V5-9, D-436)", () => {
  it("puts the bed picture and the round before Movements", async () => {
    const { installMatchMediaStub } = await import("./setup/jsdom.setup");
    installMatchMediaStub(true);
    try {
      render(
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <ToastProvider>
            <WardScreen unitId="rph-adult-secure" />
          </ToastProvider>
        </WardFlowProvider>,
      );
      const movements = await screen.findByTestId("ward-coming-and-going", {}, { timeout: 15_000 });
      const round = document.getElementById("ward-home-every-bed")!;
      const squares = screen.getByRole("region", { name: /in squares/u });
      expect(squares.compareDocumentPosition(round) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(round.compareDocumentPosition(movements) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } finally {
      installMatchMediaStub(false);
    }
  });
});

describe("Referrals tab headings (wave 4 mock-up, review FS-12)", () => {
  it('heads the list "N To answer · now" and the wait list "N Wait list · now" under This ward\'s answers', () => {
    const unit = allUnits()[0]!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ToastProvider>
          <WardScreenReferralsTab active unit={unit} waiting={1} bedRequests={0} onAccept={vi.fn()} onPull={vi.fn()} />
        </ToastProvider>
      </WardFlowProvider>,
    );
    expect(screen.getByRole("heading", { name: `Referrals to ${unit.name}` })).toBeInTheDocument();
    expect(screen.getByTestId("ward-referrals-to-answer")).toHaveTextContent("1 To answer · now");
    const answers = screen.getByRole("region", { name: "This ward\u2019s answers" });
    expect(within(answers).getByRole("heading", { name: /^\d+ Wait list\s*now$/u })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d+ waiting\b/u);
  });
});

describe("phone find button (review EH-4)", () => {
  it("is the kit's icon-only button, so its phone tap cover is 48 x 48 px", () => {
    render(<WardPhoneFind value="" onChange={vi.fn()} />);
    const open = screen.getByRole("button", { name: "Find a bed or person on this ward" });
    expect(open.className).toBe(buttonClass({ variant: "ghost", size: "sm", iconOnly: true }));
  });
});

describe("accepted people who still need a bed (REG-99; clinical sitting 26 Dec 2026, Q14)", () => {
  it("counts them on one line with a link, and says nothing when there are none", () => {
    renderPart({ acceptedNeedsBed: { count: 1, href: "/bedchart/ward/u1?tab=referrals" } });
    const link = screen.getByTestId("ward-coming-needs-bed");
    expect(link).toHaveTextContent("1 accepted, needs a bed");
    expect(link).toHaveAttribute("href", "/bedchart/ward/u1?tab=referrals");
  });

  it("leaves out anyone withdrawn, holding a bed or already on their way", () => {
    const entry = { id: "r1", state: "accepted" };
    expect(acceptedNeedsBedCount([entry, { id: "r2", state: "queued" }], [])).toBe(1);
    expect(acceptedNeedsBedCount([{ ...entry, withdrawnAt: 1 }], [])).toBe(0);
    expect(acceptedNeedsBedCount([{ ...entry, heldBedNumber: 4 }], [])).toBe(0);
    expect(acceptedNeedsBedCount([entry], [{ referralId: "r1" }])).toBe(0);
    expect(
      acceptedNeedsBedCount([entry], [{ referralId: "r1", closure: { outcome: "did_not_proceed" } as never }]),
    ).toBe(1);
  });
});
