import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { WardReferralDrawer } from "@/components/ward-management/referrals/ward-referral-drawer";
import { NO_SENDING_WARD } from "@/components/ward-management/referrals/use-ward-referral-drawer-state";
import {
  discardReferralDraft,
  forgetReferrerContact,
  keepReferralDraft,
  readKeptReferralDraft,
} from "@/components/ward-management/referrals/referral-draft-store";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  NOT_ON_SENDING_WARD_OTHER,
  NOT_ON_SENDING_WARD_REASONS,
} from "@/components/ward-management/ward-change-reasons";
import { resetWardAccessStoreForTests, setWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isbarText } from "@/components/ward-management/referrals/referral-board-sheets";
import { REFERRAL_SOURCE_WORDS } from "@/components/ward-management/referrals/referral-board-parts";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { chooseSampleReferralPerson } from "./helpers/referral-drawer-person";
import { DEFAULT_REPLY_RULES } from "@/components/ward-management/referrals/referral-due";
import { typeDate } from "./helpers/type-date-time";

/**
 * Josh, 15 Oct 2026: the New referral sheet on a ward page sends in that ward's own name, as the
 * ward's Raise referral does, so no ward desk borrows the ED or community role to refer.
 */

const route = vi.hoisted(() => ({ pathname: "/bedchart" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  discardReferralDraft();
  forgetReferrerContact();
});

const seed = seedWardFlowState();
const SENDING = "rph-adult-secure";
const sendingWard = seed.units.find((unit) => unit.id === SENDING)!;
const otherWard = seed.units.find((unit) => unit.id !== SENDING)!;
/** A synthetic patient in a bed on the sending ward, one on no ward at all, and one on another ward. */
const ON_WARD_UMRN = "UM100028";
const OFF_WARD_UMRN = "UM100023";
const OTHER_WARD_UMRN = "UM100030";
const heldBedWard = seed.units.find((unit) => unit.id === "rph-older-adult")!;
const SEEDED_REFERRAL_IDS = new Set(seed.referrals.map((referral) => referral.id));

type KeptWards = { selectedUnitIds: string[] };
type KeptReason = { notOnWard?: { unitId: string; reason: string } };

function Probe() {
  const { referrals, rejections } = useWardFlow();
  // The seeded referrals already carry authored intakes; "sent" means sent in this session.
  const sent = referrals.filter((referral) => referral.intake && !SEEDED_REFERRAL_IDS.has(referral.id));
  return (
    <>
      <output data-testid="sent">
        {JSON.stringify(sent.map(({ source, originUnitId }) => ({ source, originUnitId })))}
      </output>
      <output data-testid="errors">{rejections.map((rejection) => rejection.reason).join(";")}</output>
      <output data-testid="reasons">{sent.map((referral) => referral.intake?.reasonForReferral).join(";")}</output>
      <output data-testid="saved">
        {JSON.stringify(
          sent.map(({ source, originSiteCode, originUnitId, sendingTeamName }) => ({
            source,
            originSiteCode,
            originUnitId,
            hasSendingTeamName: sendingTeamName !== undefined,
          })),
        )}
      </output>
      <output data-testid="copy-text">
        {sent
          .map((referral) =>
            isbarText(referral, "Synthetic Person", "UM000000", "Adult", NOW_ANCHOR, DEFAULT_REPLY_RULES),
          )
          .join("\n")}
      </output>
    </>
  );
}

function answer(label: string, choice: string) {
  fireEvent.click(within(screen.getByRole("group", { name: label })).getByLabelText(choice));
}
function next(name: string) {
  fireEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
}

/** The Wards to refer card's count of chosen wards. */
function selectedCount() {
  return screen.getByText((_, el) => el?.tagName === "SPAN" && /^\d+ selected$/.test(el.textContent ?? "")).textContent;
}

function renderSheet() {
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <WardReferralDrawer onClose={vi.fn()} />
      <Probe />
    </WardFlowProvider>,
  );
}

/** Opens the sheet, chooses the person and confirms their catchment, ready for Next, referral. */
function startReferral(umrn: string) {
  renderSheet();
  chooseSampleReferralPerson(umrn);
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  fireEvent.change(screen.getByLabelText("Patient suburb"), { target: { value: "Perth" } });
  fireEvent.change(screen.getByLabelText("Community team"), { target: { value: "Inner City Clinic" } });
  fireEvent.change(screen.getByLabelText("Home region"), { target: { value: "Perth Metropolitan" } });
  fireEvent.change(screen.getByLabelText("Service area"), { target: { value: "East Metro" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm catchment" }));
  const ageBand = screen.queryByLabelText("Age band");
  if (ageBand instanceof HTMLSelectElement && !ageBand.value) fireEvent.change(ageBand, { target: { value: "Adult" } });
}

/** Walks the sheet to the wards step, with no From details chosen: a ward sender has none. */
async function walkToWards(umrn = ON_WARD_UMRN, notOnWardReason?: string, afterStart?: () => Promise<void>) {
  startReferral(umrn);
  if (afterStart) await afterStart();
  if (notOnWardReason)
    fireEvent.change(screen.getByLabelText("Why is the ward referring them?"), { target: { value: notOnWardReason } });
  next("Next");
  fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
  fireEvent.change(screen.getByLabelText(/Patient story/), { target: { value: "Synthetic ward to ward story" } });
  // LEGAL-REF (5 Nov 2026): the legal status blocks until answered; "Not yet recorded" counts.
  const legal = screen.getByLabelText("Legal status") as HTMLSelectElement;
  if (!legal.value) fireEvent.change(legal, { target: { value: "Not yet recorded" } });
  const urgent = screen.getAllByRole("radio").find((radio) => radio.getAttribute("name")?.endsWith("-urgency"));
  if (
    urgent &&
    !screen
      .getAllByRole("radio")
      .some((r) => r.getAttribute("name")?.endsWith("-urgency") && (r as HTMLInputElement).checked)
  )
    fireEvent.click(urgent);
  // The sending ward is a secure ward, so a secure bed request would list it if it were offered.
  fireEvent.click(within(screen.getByRole("group", { name: "Bed security" })).getByLabelText("Locked"));
  next("Next");
  answer("Has the patient been medically cleared?", "No");
  typeDate(screen.getByLabelText("Expected clearance"), "2026-10-07T18:00");
  fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Demo Doctor" } });
  fireEvent.change(screen.getByLabelText("Contact phone"), { target: { value: "0412345678" } });
  answer("Triage and RAMP completed", "Yes");
  answer("Anything else to attach?", "No");
  for (const label of ["Medication chart", "Observation chart"]) {
    fireEvent.change(screen.getByLabelText(label, { selector: 'input[type="file"]' }), {
      target: { files: [new File(["%PDF-1.7\nSynthetic demo chart"], `${label}.pdf`, { type: "application/pdf" })] },
    });
  }
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Replace" })).toHaveLength(2), {
    timeout: 10_000,
  });
  next("Next");
  const list = screen.getByRole("list", { name: "Destinations" });
  // A ward never refers to itself, so the sending ward is not offered.
  expect(within(list).queryByRole("checkbox", { name: new RegExp(SENDING) })).toBeNull();
  fireEvent.click(within(list).getAllByRole("checkbox")[0]!);
  expect(selectedCount()).toBe("1 selected");
}

/** Walks the sheet to Confirm and send. */
async function walkToConfirm(umrn?: string, notOnWardReason?: string, afterStart?: () => Promise<void>) {
  await walkToWards(umrn, notOnWardReason, afterStart);
  fireEvent.click(screen.getByRole("button", { name: "Review and send" }));
  expect(screen.getByRole("heading", { name: "Confirm and send" })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Demo Sender" } });
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "sender@example.com" } });
  fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "0412345678" } });
  fireEvent.change(screen.getByLabelText("Your role"), { target: { value: "Nurse" } });
  fireEvent.change(screen.getByLabelText("Location or service"), { target: { value: "Synthetic ward" } });
}

async function sendAndExpectFromSendingWard() {
  fireEvent.submit(document.getElementById("referralConfirmForm")!);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Referral sent" })).toBeVisible());
  expect(screen.getByTestId("errors")).toBeEmptyDOMElement();
  expect(JSON.parse(screen.getByTestId("sent").textContent!)).toEqual([
    { source: "psychiatric_ward", originUnitId: SENDING },
  ]);
}

/** The From card names why the sheet cannot send, in place of the ED or community choice. */
function expectNoSendingWard() {
  next("Next");
  expect(screen.getByTestId("ward-referral-drawer-no-sending-ward")).toHaveTextContent(NO_SENDING_WARD);
  expect(screen.queryByRole("button", { name: "Emergency" })).not.toBeInTheDocument();
}

describe("the New referral sheet on a ward page", () => {
  it("sends in the ward's own name, with no ED or community choice", async () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    await walkToConfirm();
    await sendAndExpectFromSendingWard();
  }, 60_000);

  // Build of audit four, item 109: a kept draft that once named a community team still saves as the
  // sending ward, with the ward's site, and the typed team name is never sent.
  it("saves a ward send as the ward, even from a kept draft holding a team name", async () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    await walkToConfirm(undefined, undefined, async () => {
      await waitFor(() => expect(readKeptReferralDraft()).not.toBeNull());
      const draft = readKeptReferralDraft<Record<string, unknown>>()!;
      cleanup();
      keepReferralDraft({ ...draft, sourceKind: "community", sendingTeam: "Synthetic Community Team" });
      renderSheet();
    });
    await sendAndExpectFromSendingWard();
    expect(JSON.parse(screen.getByTestId("saved").textContent!)).toEqual([
      {
        source: "psychiatric_ward",
        originSiteCode: sendingWard.siteCode,
        originUnitId: SENDING,
        hasSendingTeamName: false,
      },
    ]);
    // The summary's From fact and the copy text read the same site and source words.
    const site = siteByCode(sendingWard.siteCode)?.name ?? sendingWard.siteCode;
    expect(screen.getByTestId("copy-text")).toHaveTextContent(
      `from ${site} (${REFERRAL_SOURCE_WORDS.psychiatric_ward})`,
    );
  }, 60_000);

  it("never counts a kept choice of the sending ward toward the ward limit", async () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    await walkToWards();
    await waitFor(() => expect(readKeptReferralDraft<KeptWards>()?.selectedUnitIds).toHaveLength(1));
    const draft = readKeptReferralDraft<KeptWards>()!;
    cleanup();
    // A draft kept elsewhere, where the sending ward was on offer, reopens on the ward's page.
    keepReferralDraft({ ...draft, selectedUnitIds: [SENDING, ...draft.selectedUnitIds] });
    renderSheet();
    expect(selectedCount()).toBe("1 selected");
  }, 60_000);

  it("warns about a patient not in the ward's beds and asks why, never blocking", () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    startReferral(OFF_WARD_UMRN);
    expect(screen.getByTestId("ward-referral-not-on-sending-ward")).toHaveTextContent(
      `Not in a bed on ${sendingWard.name}`,
    );
    next("Next");
    expect(screen.getByRole("alert")).toHaveTextContent(`This person is not in a bed on ${sendingWard.name}`);
    fireEvent.change(screen.getByLabelText("Why is the ward referring them?"), {
      target: { value: NOT_ON_SENDING_WARD_REASONS[0] },
    });
    next("Next");
    // The story sits in the "More clinical detail" fold, closed until something is in it.
    fireEvent.click(within(screen.getByTestId("ward-referral-fold-clinical")).getByText("More clinical detail"));
    expect(screen.getByLabelText(/Patient story/)).toBeVisible();
  });

  it("sends a patient not in the ward's beds with the reason in the referral", async () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    await walkToConfirm(OFF_WARD_UMRN, NOT_ON_SENDING_WARD_REASONS[0]);
    await sendAndExpectFromSendingWard();
    expect(screen.getByTestId("reasons")).toHaveTextContent(
      `Not in a bed on ${sendingWard.name}: ${NOT_ON_SENDING_WARD_REASONS[0]}.`,
    );
  }, 60_000);

  it("stops a patient who already holds a bed on another ward, which the bed pull would refuse", () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    startReferral(OTHER_WARD_UMRN);
    expect(screen.getByTestId("ward-referral-not-on-sending-ward")).toHaveTextContent(
      `They already have a bed, or a pulled bed, on ${heldBedWard.name}`,
    );
    expect(screen.queryByLabelText("Why is the ward referring them?")).toBeNull();
    next("Next");
    expect(screen.getByRole("alert")).toHaveTextContent(
      `This person already has a bed, or a pulled bed, on ${heldBedWard.name}`,
    );
    expect(screen.queryByLabelText(/Patient story/)).not.toBeVisible();
    // A community team takes no ward bed, so the same person is only asked why.
    fireEvent.click(screen.getByTestId("ward-referral-refer-to-community"));
    expect(screen.getByTestId("ward-referral-not-on-sending-ward")).not.toHaveTextContent("new admission");
    expect(screen.getByLabelText("Why is the ward referring them?")).toBeVisible();
  });

  it("warns on the reason for referral when the ward gives another reason, within the length left", () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    startReferral(OFF_WARD_UMRN);
    fireEvent.change(screen.getByLabelText("Why is the ward referring them?"), {
      target: { value: NOT_ON_SENDING_WARD_OTHER },
    });
    next("Next");
    const reason = screen.getByLabelText(/Reason for referral/) as HTMLInputElement;
    fireEvent.change(reason, { target: { value: "" } });
    fireEvent.click(screen.getByTestId("ward-referral-no-known-risks"));
    fireEvent.change(screen.getByLabelText(/Patient story/), { target: { value: "Synthetic ward to ward story" } });
    // Form rule (design audit FORM-REF, 5 Nov 2026): a blank reason warns in "Before you send" and
    // the next step opens; the length limit still blocks.
    expect(screen.getByTestId("ward-referral-send-warnings")).toHaveTextContent("reason for referral");
    next("Next");
    expect(screen.queryByText("Give the reason for referral.")).not.toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("group", { name: "Referral sections" })).getByRole("button", { name: "Referral" }),
    );
    const room = 1000 - `Not in a bed on ${sendingWard.name}: ${NOT_ON_SENDING_WARD_OTHER}.`.length - 1;
    expect(reason.maxLength).toBe(room);
    fireEvent.change(reason, { target: { value: "x".repeat(room + 1) } });
    expect(screen.getByText(`Shorten to ${room} characters or fewer`)).toBeVisible();
  });

  it("keeps the ward's reason in a kept draft, and asks again on another ward's page", async () => {
    route.pathname = `/bedchart/ward/${SENDING}`;
    startReferral(OFF_WARD_UMRN);
    fireEvent.change(screen.getByLabelText("Why is the ward referring them?"), {
      target: { value: NOT_ON_SENDING_WARD_REASONS[1] },
    });
    await waitFor(() =>
      expect(readKeptReferralDraft<KeptReason>()?.notOnWard).toEqual({
        unitId: SENDING,
        reason: NOT_ON_SENDING_WARD_REASONS[1],
      }),
    );
    const draft = readKeptReferralDraft<KeptReason>()!;
    cleanup();
    keepReferralDraft(draft);
    renderSheet();
    expect(screen.getByLabelText("Why is the ward referring them?")).toHaveValue(NOT_ON_SENDING_WARD_REASONS[1]);
    cleanup();
    route.pathname = `/bedchart/ward/${otherWard.id}`;
    keepReferralDraft(draft);
    renderSheet();
    expect(screen.getByLabelText("Why is the ward referring them?")).toHaveValue("");
  });

  it("says why it cannot send from a ward page that names no ward", () => {
    route.pathname = "/bedchart/ward/not-a-ward";
    startReferral(ON_WARD_UMRN);
    expectNoSendingWard();
  });

  it("never sends from the ward a statistics page is about", () => {
    route.pathname = `/bedchart/statistics/ward/${SENDING}`;
    startReferral(ON_WARD_UMRN);
    expectNoSendingWard();
  });

  it("off a ward page, a ward desk with one ward sends from that ward", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [SENDING] } });
    });
    route.pathname = "/bedchart/referrals/new";
    await walkToConfirm();
    await sendAndExpectFromSendingWard();
  }, 60_000);

  it("off a ward page, a desk covering two wards is asked for a ward's page when the person is on neither", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [SENDING, otherWard.id] } });
    });
    route.pathname = "/bedchart/referrals/new";
    startReferral(OFF_WARD_UMRN);
    expectNoSendingWard();
  });

  it("a desk covering two wards sends from the ward the person is on, not its first (R2-24-12)", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: [otherWard.id, SENDING] } });
    });
    route.pathname = "/bedchart/referrals/new";
    await walkToConfirm();
    await sendAndExpectFromSendingWard();
  }, 60_000);
});
