import "@testing-library/jest-dom/vitest";
import { useEffect, useRef } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WardReferralInbox } from "@/components/ward-management/referrals/ward-referral-inbox";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { WardArrivalCheck } from "@/components/ward-management/ward/ward-arrival-check";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import { WardReferralDetailDrawer } from "@/components/ward-management/ward/ward-referral-detail";
import { ToastProvider } from "@/components/wf/toast-provider";

/* Clinical sitting 26 Dec 2026, Q4 and Q6, and MR-21, on the screens. Synthetic data only. */
const seed = seedWardFlowState();
const UNIT = seed.units.find((unit) => unit.cohort === "Adult")!;

vi.mock("next/navigation", () => ({
  usePathname: () => `/bedchart/ward/${encodeURIComponent(UNIT.id)}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

afterEach(cleanup);

function Refer() {
  const { dispatch } = useWardFlow();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    dispatch({
      type: "RECEIVE_REFERRAL",
      role: "community",
      now: NOW_ANCHOR,
      ageBand: "Adult",
      source: "community",
      originSiteCode: "BTY",
      urgency: 2,
      destinations: [
        {
          kind: "psychiatric_ward",
          unitId: UNIT.id,
          sex: "Female",
          gender: "Female",
          secureBedNeeded: true,
          involuntaryBedNeeded: false,
          highAcuityNursingNeeded: true,
        },
      ],
      homeRegion: "Perth Metropolitan",
      suburb: { kind: "named", name: "Bentley" },
      transportNeeded: true,
      history: "Synthetic accept facts case.",
    });
  }, [dispatch]);
  return null;
}

describe("one-press Accept in the ward's referral inbox (DA-073)", () => {
  it("shows who this is, what they need and the five facts, with gaps said", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Refer />
          <WardReferralInbox unitId={UNIT.id} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const story = (await screen.findAllByText("Synthetic accept facts case."))[0]!;
    const card = story.closest("article")!;
    expect(within(card).getByText(/Adult · Female · .*Locked bed needed · High acuity/u)).toBeInTheDocument();
    const facts = within(card).getByTestId(/^ward-referral-inbox-facts-/u);
    expect(facts.querySelectorAll("dt")).toHaveLength(5);
    expect(facts.querySelector('[data-fact="legal"]')).toHaveTextContent("Not recorded");
    expect(facts.querySelector('[data-fact="risk"]')).toHaveTextContent("Not recorded");
  });
});

describe("the whole referral after accepting (R2-37-8)", () => {
  it("opens to read only, with no Accept or Decline", () => {
    const movement = seed.movements.find((candidate) => candidate.patientId !== undefined)!;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardReferralDetailDrawer
          movement={movement}
          unit={UNIT}
          now={NOW_ANCHOR}
          identity={resolveSubjectPatient(movement, seed)}
          onClose={() => {}}
          blocked={undefined}
        />
      </WardFlowProvider>,
    );
    expect(screen.queryByRole("button", { name: /^Accept/u })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Decline/u })).toBeNull();
  });
});

function Correct() {
  const { dispatch, referrals } = useWardFlow();
  const sent = referrals.find((referral) => referral.history === "Synthetic accept facts case.");
  const id = sent && !sent.corrections?.length ? sent.id : undefined;
  useEffect(() => {
    if (id)
      dispatch({
        type: "ADD_REFERRAL_CORRECTION",
        role: "community",
        now: NOW_ANCHOR,
        referralId: id,
        note: "Synthetic correction.",
      });
  }, [dispatch, id]);
  return null;
}

describe("a referral put right after sending (R2-37-7)", () => {
  it("is marked Corrected, with the note, where the ward answers", async () => {
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <Refer />
          <Correct />
          <WardReferralInbox unitId={UNIT.id} />
        </WardFlowProvider>
      </ToastProvider>,
    );
    const notes = await screen.findByTestId("ward-referral-corrected-notes");
    expect(notes).toHaveTextContent("Corrected");
    expect(notes).toHaveTextContent("Synthetic correction.");
  });
});

describe("check-in with no bed pulled (MR-21)", () => {
  const movement = seed.movements.find(
    (candidate) => candidate.stage === "moving" && candidate.admissionId === undefined,
  )!;
  const bed = (bedNumber: number, status: BedItem["status"]) => ({ bedNumber, status }) as BedItem;
  const open = (beds: BedItem[], onConfirm = vi.fn()) => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardArrivalCheck movement={movement} unit={UNIT} beds={beds} onConfirm={onConfirm} onClose={() => {}} />
      </WardFlowProvider>,
    );
    return onConfirm;
  };

  it("asks which bed first, then names it on the identity check and hands it on", async () => {
    const onConfirm = open([bed(3, "ready"), bed(7, "ready"), bed(9, "closed")]);
    fireEvent.click(await screen.findByRole("radio", { name: /Bed 07/u }));
    fireEvent.click(screen.getByRole("button", { name: "Use this bed" }));
    expect(await screen.findByTestId("ward-arrival-identity-bed")).toHaveTextContent("Bed 07");
    fireEvent.click(screen.getByRole("button", { name: "Record check-in" }));
    expect(onConfirm).toHaveBeenCalledWith(expect.anything(), 7);
  });

  it("never blocks an arrival when no bed is ready, and says so", async () => {
    open([bed(9, "closed")]);
    expect(await screen.findByTestId("ward-arrival-identity-bed")).toHaveTextContent(
      "No bed ready. They wait for one.",
    );
  });
});
