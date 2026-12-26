import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/referrals",
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ToastProvider } from "@/components/wf/toast-provider";
import { ReferralBoard } from "@/components/ward-management/referrals/referral-board";
import { referralAllWardsDeclined } from "@/components/ward-management/referrals/referral-board-model";
import { useWardFlow, WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * P154 (Josh, 27 October 2026, 9:24 PM AWST, option A): phone and desktop both read
 * "Ward bed · ED · More than one · Community · Declined once", and each referral is counted once
 * under its type (A2-13): one asking for more than one kind of place sits under More than one.
 */

const TYPE_KEYS = ["ward", "ed", "both", "community"] as const;
const LABELS = ["Ward bed", "ED review", "More than one ask", "Community", "Declined once"];

function setPhone(phone: boolean) {
  const mm = (query: string) => ({
    matches: phone
      ? query === "(max-width: 46.4375rem)" || query === "(max-width: 40rem)"
      : query === "(min-width: 64rem)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: mm });
}

function QueueProbe() {
  const { referrals } = useWardFlow();
  const waiting = referralQueueOrder(referrals);
  // Clinical sitting 26 Dec 2026, Q13: a referral every asked ward declined stays in the queue too.
  const declined = referrals.filter((referral) => !waiting.includes(referral) && referralAllWardsDeclined(referral));
  return <p data-testid="queue-probe">{waiting.length + declined.length}</p>;
}

function renderBoard() {
  render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralBoard />
        <QueueProbe />
      </WardFlowProvider>
    </ToastProvider>,
  );
  return Number(screen.getByTestId("queue-probe").textContent);
}

/** "3Ward bed" -> ["Ward bed", 3] */
function split(el: HTMLElement): [string, number] {
  // A chip's spoken copy of its count (", 3") is for a screen reader; read what is shown.
  const shown = el.cloneNode(true) as HTMLElement;
  shown.querySelectorAll(".sr-only").forEach((node) => node.remove());
  const text = (shown.textContent ?? "").trim();
  const m = /^(\d+)\s*(.+)$/.exec(text) ?? /^(.+?)\s*(\d+)$/.exec(text);
  expect(m, `no count in "${text}"`).not.toBeNull();
  return /^\d/.test(text) ? [m![2]!.trim(), Number(m![1])] : [m![1]!.trim(), Number(m![2])];
}

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe("P154: one type chip set on phone and desktop, each referral counted once", () => {
  it("phone chips read Ward bed · ED · More than one · Community · Declined once; types sum to the queue", () => {
    setPhone(true);
    const queued = renderBoard();
    // Item 79 (18 Dec 2026): on a short list (eight rows or fewer) the chip row is hidden altogether.
    if (queued <= 8) {
      expect(screen.queryByRole("list", { name: "Referral highlights" })).toBeNull();
      return;
    }
    // Page tops (Josh, 9 Nov 2026): the type chips are the slate's quick chips.
    const group = screen.getByRole("list", { name: "Referral highlights" });
    const chips = within(group).getAllByRole("button").map(split);
    // Referrals redesign (31 Oct 2026): a chip with nobody in it hides, so the chips shown keep this
    // order and each holds someone; the types shown still sum to the queue (each counted once).
    expect(chips.map(([label]) => label)).toEqual(LABELS.filter((label) => chips.some(([shown]) => shown === label)));
    expect(chips.every(([, n]) => n > 0)).toBe(true);
    expect(queued).toBeGreaterThan(0);
    const types = chips.filter(([label]) => label !== "Declined once");
    expect(types.length).toBeGreaterThanOrEqual(2);
    expect(types.reduce((sum, [, n]) => sum + n, 0)).toBe(queued);
  });

  it("desktop pills read Ward bed · ED · More than one · Community (+ Declined once), same counts as phone", () => {
    setPhone(true);
    if (renderBoard() <= 8) {
      // Item 79: a short list shows no chips on either layout.
      expect(screen.queryByTestId("ward-referral-phone-chip-ward")).toBeNull();
      return;
    }
    // Referrals redesign (31 Oct 2026): empty type chips hide on both, so compare the ones shown.
    const phone = TYPE_KEYS.flatMap((key) => {
      const chip = screen.queryByTestId(`ward-referral-phone-chip-${key}`);
      return chip ? [split(chip)] : [];
    });
    const phoneRefused = screen.queryByTestId("ward-referral-phone-chip-refused")?.textContent ?? null;
    document.body.innerHTML = "";
    setPhone(false);
    const queued = renderBoard();
    // Page tops (Josh, 9 Nov 2026): Decision overdue is a hero figure; the type chips and Declined once
    // are the slate's quick chips, the same set as the phone's (hidden, like the rest, while nobody is in it).
    const group = screen.getByRole("list", { name: "Referral highlights" });
    const pills = within(group).getAllByRole("button").map(split);
    const order = ["Tier 1", "Ward bed", "ED review", "More than one ask", "Community", "Declined once"];
    expect(pills.map(([label]) => label)).toEqual(order.filter((label) => pills.some(([shown]) => shown === label)));
    expect(pills.every(([, n]) => n > 0)).toBe(true);
    const types = pills.filter(([label]) => !["Decision overdue", "Tier 1", "Declined once"].includes(label));
    expect(types).toEqual(phone);
    expect(types.reduce((sum, [, n]) => sum + n, 0)).toBe(queued);
    const refused = screen.queryByTestId("ward-referral-highlight-refused");
    expect(refused?.textContent ?? null).toBe(phoneRefused);
    if (refused) expect(refused).toHaveTextContent("Declined once");
  });
});
