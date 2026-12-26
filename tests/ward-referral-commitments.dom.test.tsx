import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/handover",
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

import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { CallSheet } from "@/components/ward-management/coordinator/call-sheet";
import { HandoverPage } from "@/components/ward-management/handover/handover-page";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function inProvider(children: ReactNode) {
  return render(<WardFlowProvider initialNow={NOW_ANCHOR}>{children}</WardFlowProvider>);
}

describe("Coordinated call sheet (closing-the-loop package A)", () => {
  it("groups the seeded open requests by ward and shows the recorded facts, with nothing to email", () => {
    inProvider(<CallSheet />);
    const sheet = screen.getByTestId("ward-call-sheet");
    const youth = screen.getByTestId("ward-call-sheet-bty-youth");
    expect(youth).toHaveTextContent("Last contact");
    expect(youth).toHaveTextContent("Call back later");
    // D-141 (11 Nov 2026): RF-RD06 now names the SCGH Mental Health Unit, so 3 rather than 4, and
    // RF-001's seeded ask shows.
    expect(youth).toHaveTextContent("3 referrals, 1 item asked of the referrer");
    expect(screen.getByTestId("ward-call-sheet-item-bty-youth-RF-001")).toHaveTextContent("Promise overdue");
    expect(screen.getByTestId("ward-call-sheet-item-bty-youth-RF-001-chases")).toHaveTextContent("Asked 3 times");
    expect(screen.getByTestId("ward-call-sheet-fsh-older-adult")).toBeInTheDocument();
    // Screen and print only: no mail, share or outside link anywhere on the sheet.
    for (const link of within(sheet).queryAllByRole("link")) {
      expect(link.getAttribute("href")).toMatch(/^\/bedchart\/referrals\?referral=/);
    }
    // The print frame's own page styles name a "shared" page, so only what is drawn is read.
    const drawn = sheet.cloneNode(true) as HTMLElement;
    drawn.querySelectorAll("style").forEach((style) => style.remove());
    expect(drawn.innerHTML).not.toMatch(/mailto:|share/i);
    expect(sheet.textContent).not.toMatch(/suggested|recommended|best|priority score/i);
  });

  it("records one call outcome against the referral ticked", async () => {
    const user = userEvent.setup();
    inProvider(<CallSheet />);
    await user.click(screen.getByTestId("ward-call-sheet-about-bty-youth-RF-001"));
    await user.selectOptions(screen.getByTestId("ward-call-sheet-outcome-bty-youth"), "no_answer");
    await user.selectOptions(screen.getByTestId("ward-call-sheet-callback-bty-youth"), "60");
    await user.click(screen.getByTestId("ward-call-sheet-record-bty-youth"));
    expect(screen.getByTestId("ward-call-sheet-item-bty-youth-RF-001-chases")).toHaveTextContent("Asked 4 times");
    expect(screen.getByTestId("ward-call-sheet-bty-youth")).toHaveTextContent("No answer");
  });
});

describe("Handover carries open promises over (closing-the-loop package A)", () => {
  it("lists the seeded overdue promise and the callback still to come, each linked to its referral", async () => {
    const user = userEvent.setup();
    inProvider(<HandoverPage />);
    // Page tops (9 Nov 2026): the top's act row names the overdue reply; the card lists all of them.
    expect(screen.getByTestId("ward-handover-promises-act")).toHaveTextContent("1 ward reply overdue");
    // REG-107: something is overdue, so the list is open by itself; the button still hides and shows it.
    expect(screen.getByTestId("ward-handover-open-promises")).toBeInTheDocument();
    await user.click(screen.getByTestId("ward-handover-promises-toggle"));
    expect(screen.queryByTestId("ward-handover-open-promises")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("ward-handover-promises-toggle"));
    const panel = screen.getByTestId("ward-handover-open-promises");
    expect(within(panel).getAllByTestId(/^ward-handover-promise-RF-/u)).toHaveLength(2);
    const rf001 = within(panel).getByTestId("ward-handover-promise-RF-001");
    expect(rf001).toHaveTextContent("Overdue");
    expect(within(rf001).getByRole("link")).toHaveAttribute("href", referralBoardHref("RF-001"));
    expect(within(panel).getByTestId("ward-handover-promise-RF-005")).toHaveTextContent("ring back");
  });

  it("lists an overdue carer call back without a press, and Hide list still closes it (REG-107, D-718)", async () => {
    let flow!: ReturnType<typeof useWardFlow>;
    function Probe() {
      const value = useWardFlow();
      useEffect(() => {
        flow = value;
      }, [value]);
      return null;
    }
    inProvider(
      <>
        <HandoverPage />
        <Probe />
      </>,
    );
    expect(screen.queryByText("Carer wants a call back")).not.toBeInTheDocument();
    const stay = flow.admissions.find((admission) => admission.state === "occupied")!;
    act(() => {
      void flow.dispatch({
        type: "RECORD_CARER_CALLBACK",
        role: "coordinator",
        now: NOW_ANCHOR - 60,
        admissionId: stay.id,
        bestAfter: NOW_ANCHOR - 30,
      });
    });
    const panel = screen.getByTestId("ward-handover-open-promises");
    expect(within(panel).getByText("Carer wants a call back")).toBeInTheDocument();
    // Hide list still closes it.
    await userEvent.setup().click(screen.getByTestId("ward-handover-promises-toggle"));
    expect(screen.queryByTestId("ward-handover-open-promises")).not.toBeInTheDocument();
  });
});
