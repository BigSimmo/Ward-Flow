import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/bedchart/settings",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { SettingsScreen } from "@/components/ward-management/settings/settings-screen";
import { AccessLog } from "@/components/ward-management/settings/access-log";
import { WardFlowProvider, useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { ToastProvider } from "@/components/wf";
import { usePageFormsUnsaved } from "@/components/wf/sheet-leave";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import {
  readWardAccessSnapshot,
  resetWardAccessStoreForTests,
  setWardAccess,
} from "@/components/ward-management/shell/ward-access-store";
import { resetLocalAccessAdminForTests } from "@/components/ward-management/shell/ward-access-admin-store";
import {
  StepUpReauthContext,
  forgetStepUp,
  useStepUp,
  type StepUpResult,
} from "@/components/ward-management/shell/ward-step-up";
import {
  SharedAccessContext,
  type SharedAccessApi,
} from "@/components/ward-management/shell/ward-shared-access-context";
import { setWardFeatureFlagOnDevice } from "@/components/ward-management/shell/ward-feature-flag-store";
import { sharedMembership } from "@/components/ward-management/settings/access-shared-source";
import { membershipStatus } from "@/components/ward-management/ward-access-admin";

/**
 * The Settings Access tab (role access plan, later pass): an Access admin desk gives and
 * removes roles, a nurse in charge gives cover, and each change asks to confirm it is you first.
 * Made-up demonstration staff only.
 */
afterEach(() => {
  cleanup();
  act(() => {
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
    resetLocalAccessAdminForTests();
  });
  forgetStepUp();
});

// Audit two #124 (Josh, 28 Nov 2026): the Access log's one home is Governance, Audit trail; Settings
// keeps a link card. `withLog` mounts the log card itself, as Governance does, in the same providers.
function settings(withLog = false) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <SettingsScreen />
        {withLog ? <AccessLog /> : null}
      </WardFlowProvider>
    </ToastProvider>,
  );
}

function AdvanceClock() {
  const { dispatch, now } = useWardFlow();
  return (
    <button
      type="button"
      data-testid="test-advance-clock"
      onClick={() => dispatch({ type: "ADVANCE_CLOCK", role: "demo", now, minutes: 120 })}
    >
      advance clock
    </button>
  );
}

function sharedSettings(api: SharedAccessApi, reauthenticate: (password: string) => Promise<void>, withLog = false) {
  return render(
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <AdvanceClock />
        <StepUpReauthContext.Provider value={reauthenticate}>
          <SharedAccessContext.Provider value={{ api, actorId: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4" }}>
            <SettingsScreen />
            {withLog ? <AccessLog /> : null}
          </SharedAccessContext.Provider>
        </StepUpReauthContext.Provider>
      </WardFlowProvider>
    </ToastProvider>,
  );
}

/**
 * Audit (31 Oct 2026): the Give a role and Give cover forms start empty, so a role or cover is never
 * given to whoever was first in a list. Choose each field, in order, as a person would: a set value
 * (role "ward", the old default) or else the first real option. Each later list depends on the one
 * before, so the selects are read again after every choice.
 */
function choose(container: HTMLElement, picks: Readonly<Record<string, string>> = {}) {
  for (let index = 0; ; index++) {
    const select = within(container).queryAllByRole("combobox")[index] as HTMLSelectElement | undefined;
    if (!select) return;
    if (select.value !== "") continue;
    const label = select.closest("label")?.textContent ?? select.getAttribute("aria-label") ?? "";
    const wanted = Object.entries(picks).find(([field]) => label.startsWith(field))?.[1];
    const options = [...select.options].filter((option) => !option.disabled && option.value !== "");
    const option = wanted ? options.find((candidate) => candidate.value === wanted) : options[0];
    if (!option) return;
    fireEvent.change(select, { target: { value: option.value } });
  }
}
const chooseGrant = () => choose(screen.getByTestId("ward-access-grant"), { Role: "ward" });

/** Presses a button in the kit confirm, which loads on demand. */
async function press(name: string) {
  const button = await screen.findByRole("button", { name });
  await act(async () => fireEvent.click(button));
}

function confirmStepUp() {
  const dialog = screen.getByTestId("ward-step-up");
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm and carry on" }));
}

/** What the page's one leave guard reads. */
function Unsaved() {
  return <output data-testid="test-unsaved">{String(usePageFormsUnsaved())}</output>;
}

// Fix 56: Access saves skip the board's dispatch, so the form has to be told that it was saved.
it("holds nothing unsaved after a role is given, also when the sign-in was already confirmed", async () => {
  act(() => {
    setWardFeatureFlagOnDevice("role-access", true);
    setWardAccess({ role: "admin", scope: { kind: "statewide" } });
  });
  // The guard is on the page before the form is drawn, as it is after a move from another page.
  const page = (drawn: boolean) => (
    <ToastProvider>
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <Unsaved />
        {drawn ? <SettingsScreen /> : null}
      </WardFlowProvider>
    </ToastProvider>
  );
  const view = render(page(false));
  view.rerender(page(true));
  fireEvent.click((await screen.findAllByRole("button", { name: /^Give for/u }))[0]!);
  await screen.findByTestId("ward-step-up");
  await act(async () => confirmStepUp());
  await waitFor(() => expect(screen.queryByTestId("ward-step-up")).toBeNull());

  chooseGrant();
  await waitFor(() => expect(screen.getByTestId("test-unsaved")).toHaveTextContent("true"));
  // The save answers before the form's own read of the press, as it does in a browser.
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  try {
    await act(async () => void fireEvent.click(screen.getByTestId("ward-access-grant-submit")));
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Given:");
    act(() => void vi.runAllTimers());
  } finally {
    vi.useRealTimers();
  }
  expect(screen.getByTestId("test-unsaved")).toHaveTextContent("false");
});

describe("the Access tab", () => {
  // Settings by role (Josh, 3 Nov 2026, ST1), Settings overhaul (Josh, 16 Nov 2026, D-257): a ward or
  // ED desk asks for cover from Your desk; a desk that manages roles (the access admin and a
  // statewide coordinator) has Staff access, which holds its cover with the roles.
  it("is not offered with the role-access flag off", () => {
    settings();
    expect(screen.queryByTestId("ward-settings-jump-access")).not.toBeInTheDocument();
    expect(document.querySelector('[data-pane="access"]')).toBeNull();
    expect(screen.queryByTestId("ward-access-cover")).not.toBeInTheDocument();
    // Anti-vacuity: the same statewide desk with the flag on has Staff access, which holds its cover;
    // Your desk does not.
    cleanup();
    act(() => setWardFeatureFlagOnDevice("role-access", true));
    settings();
    expect(screen.getByTestId("ward-settings-jump-access")).toHaveTextContent("Staff access");
    expect(
      within(document.getElementById("settings-section-access")!).getByTestId("ward-access-cover"),
    ).toBeInTheDocument();
    expect(
      within(document.getElementById("settings-section-you")!).queryByTestId("ward-access-cover"),
    ).not.toBeInTheDocument();
  });

  it("gives a statewide coordinator both cover and the roles lists", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    });
    settings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-you"));
    expect(screen.getByTestId("ward-access-cover")).toBeInTheDocument();
    expect(screen.getByTestId("ward-access-roles")).toBeInTheDocument();
    expect(screen.getByText(/As a statewide coordinator you also give and remove roles/u)).toBeInTheDocument();
  });

  it("opens an Access admin desk on the roles list, and gives a role after a fresh confirm", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings();
    // The access admin's page opens on Access: it is the first section and the first jump.
    expect(document.querySelector("[data-pane]")).toHaveAttribute("data-pane", "access");
    expect(screen.getAllByTestId(/^ward-settings-jump-/)[0]).toHaveAttribute(
      "data-testid",
      "ward-settings-jump-access",
    );
    expect(screen.getByTestId("ward-access-requests")).toHaveTextContent("2 open requests");
    expect(screen.queryByTestId("ward-access-waiting")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Approve$/u })).not.toBeInTheDocument();
    const formerPending = screen
      .getAllByTestId("ward-access-role-row")
      .find((row) => row.textContent?.includes("Demo staff D"));
    // Polish r2: an active role carries no status chip; only an exception (inactive, ended) does.
    expect(formerPending).toHaveTextContent("never used");
    expect(formerPending).not.toHaveTextContent(/Inactive|Ended|Waiting/u);

    // Nothing is chosen for the admin, so Give role waits until every field is set.
    expect(screen.getByTestId("ward-access-grant-submit")).toHaveAttribute("aria-disabled", "true");
    chooseGrant();
    expect(screen.getByTestId("ward-access-grant-submit")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(screen.getByTestId("ward-access-grant-submit"));
    await act(async () => confirmStepUp());
    expect(await screen.findByTestId("ward-access-result")).toHaveTextContent("Given: Demo access admin 2");

    expect(screen.queryByTestId("ward-step-up")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ward-access-waiting")).not.toBeInTheDocument();

    // REG-50: the form empties, and the same role at the same place is not given twice.
    const submit = screen.getByTestId("ward-access-grant-submit");
    expect(within(screen.getByTestId("ward-access-grant")).getByRole("combobox", { name: "Person" })).toHaveValue("");
    const rows = screen.getAllByTestId("ward-access-role-row").length;
    chooseGrant();
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("ward-access-grant")).toHaveTextContent("Already holds this role. It ends in 30 days.");
    await act(async () => fireEvent.click(submit));
    expect(screen.getAllByTestId("ward-access-role-row")).toHaveLength(rows);
  });

  it("changes the end, longer or shorter, and never keeps the longer role beside a shorter one (REG-50)", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings();
    const form = screen.getByTestId("ward-access-grant");
    const submit = () => screen.getByTestId("ward-access-grant-submit");
    const ends = () => within(form).getByRole("combobox", { name: "Ends" });
    const give = (days: string) => {
      choose(form);
      fireEvent.change(ends(), { target: { value: days } });
      expect(submit()).not.toHaveAttribute("aria-disabled");
      fireEvent.click(submit());
    };
    const rows = () => screen.getAllByTestId("ward-access-role-row").map((row) => row.textContent ?? "");
    const before = rows().length;
    give("180");
    await act(async () => confirmStepUp());
    expect(rows()).toHaveLength(before + 1);
    expect(rows().filter((row) => row.includes("ends in 180 days"))).toHaveLength(1);

    await act(async () => give("90"));
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent(/^End changed: .*now ends in 90 days\.$/u);
    expect(rows()).toHaveLength(before + 1);
    expect(rows().filter((row) => row.includes("ends in 180 days"))).toHaveLength(0);

    choose(form);
    fireEvent.change(ends(), { target: { value: "90" } });
    expect(submit()).toHaveAttribute("aria-disabled", "true");
    expect(form).toHaveTextContent("Already holds this role. It ends in 90 days.");
  });

  it("offers Give back after a role is removed (REG-266)", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings();
    const list = () => screen.getAllByTestId("ward-access-role-row").map((row) => row.textContent);
    const before = list();
    await act(async () => fireEvent.click(screen.getAllByTestId("ward-access-role-remove")[0]));
    await press("Remove role");
    await act(async () => confirmStepUp());
    expect(list()).toHaveLength(before.length - 1);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Give back" })));
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent(/^Given back: Demo staff A, Nurse in charge/u);
    expect(list()).toHaveLength(before.length);
  });

  it("names the person on a declined or given request and offers Undo (item 172)", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings();
    const requests = screen.getByTestId("ward-access-requests");
    fireEvent.click(within(requests).getAllByRole("button", { name: "Decline" })[0]!);
    await act(async () => confirmStepUp());
    expect(await screen.findByTestId("ward-access-result")).toHaveTextContent("Request from Demo staff F declined.");
    expect(screen.getByTestId("ward-access-requests")).toHaveTextContent("1 open request");
    fireEvent.click(screen.getByTestId("ward-access-undo"));
    await waitFor(() =>
      expect(screen.getByTestId("ward-access-result")).toHaveTextContent(
        "Undone: request from Demo staff F is open again.",
      ),
    );
    expect(screen.getByTestId("ward-access-requests")).toHaveTextContent("2 open requests");

    // Give, then Undo: the request is open again and the role is ended, inside the same sign-in window.
    fireEvent.click(
      within(screen.getByTestId("ward-access-requests")).getAllByRole("button", { name: /^Give for/u })[0]!,
    );
    expect(await screen.findByTestId("ward-access-result")).toHaveTextContent("Request from Demo staff F given for");
    fireEvent.click(screen.getByTestId("ward-access-undo"));
    await waitFor(() => expect(screen.getByTestId("ward-access-result")).toHaveTextContent("the role is ended"));
    expect(screen.getByTestId("ward-access-requests")).toHaveTextContent("2 open requests");
  });

  const sharedRow = (approved: boolean, kind: "role" | "cover" = "role") => ({
    id: "membership-admin",
    actorId: "synthetic-admin",
    role: "admin",
    scope: { kind: "statewide" },
    kind,
    grantedBy: "synthetic-coordinator",
    approved,
    approvedBy: null,
    minutes: { granted: -60, expires: 1440, lastUsed: null },
  });

  it("shows a grant with empty approval fields as active without inventing an approver", () => {
    const membership = sharedMembership(sharedRow(true), NOW_ANCHOR);
    expect(membership).not.toBeNull();
    expect(membership!.approvedBy).toBeNull();
    expect(membershipStatus(membership!, NOW_ANCHOR)).toBe("active");
  });

  it("shows a role an older backend still holds back as inactive, never Active", () => {
    const membership = sharedMembership(sharedRow(false), NOW_ANCHOR);
    expect(membership).not.toBeNull();
    expect(membership!.approvedBy).toBeNull();
    expect(membershipStatus(membership!, NOW_ANCHOR)).toBe("inactive");
    expect(membershipStatus(sharedMembership(sharedRow(false, "cover"), NOW_ANCHOR)!, NOW_ANCHOR)).toBe("active");
  });

  it("changes nothing when the confirm is cancelled", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings();
    const rows = screen.getAllByTestId("ward-access-role-row").length;
    chooseGrant();
    fireEvent.click(screen.getByTestId("ward-access-grant-submit"));
    await act(async () =>
      fireEvent.click(within(screen.getByTestId("ward-step-up")).getByRole("button", { name: "Cancel" })),
    );
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Cancelled. Nothing was changed.");
    expect(screen.getAllByTestId("ward-access-role-row")).toHaveLength(rows);
  });

  it("finds a role by name, role or place, names each Remove, and shows the current desk as You", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "coordinator", scope: { kind: "statewide" } });
    });
    settings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-access"));
    const own = screen.getAllByTestId("ward-access-role-row")[0];
    expect(own).toHaveTextContent(/^You, .+Bed coordinator · Statewide/);
    expect(within(own).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove ED clinician for Demo staff B" })).toHaveTextContent(
      "Remove ED clinician",
    );
    const search = screen.getByRole("searchbox", { name: "Find a person by name, role or place" });
    fireEvent.change(search, { target: { value: "south metro" } });
    expect(screen.getAllByTestId("ward-access-role-row")).toHaveLength(1);
    expect(screen.getByTestId("ward-access-role-row")).toHaveTextContent("Demo staff D");
    fireEvent.change(search, { target: { value: "nobody" } });
    expect(screen.queryByTestId("ward-access-role-row")).not.toBeInTheDocument();
  });

  it("asks before removing a role, and removes nothing when told to keep it (WF-34)", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    settings();
    const rows = screen.getAllByTestId("ward-access-role-row").length;
    const remove = screen.getAllByTestId("ward-access-role-remove")[0];
    await act(async () => fireEvent.click(remove));
    // The confirm is the kit dialog when its host is mounted, else the browser's own. The kit dialog
    // loads on demand, so wait for one or the other before choosing.
    const keepButton = () => screen.queryByRole("button", { name: "Keep role" });
    await waitFor(() => expect(keepButton() !== null || confirm.mock.calls.length === 1).toBe(true));
    const keep = keepButton();
    if (keep) await act(async () => fireEvent.click(keep));
    else expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("ward-step-up")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("ward-access-role-row")).toHaveLength(rows);
    confirm.mockRestore();
  });

  it("lets a nurse in charge give cover of their own ward, and end it", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } });
    });
    settings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-you"));
    // D-768: who ends someone's access at any hour, by role only.
    expect(screen.getByTestId("ward-access-end-contact")).toHaveTextContent(
      "To end someone's access at any hour, ring the statewide bed coordinator.",
    );
    // Nothing is chosen for the nurse in charge: the place, the colleague and the length start empty.
    expect(screen.getByTestId("ward-access-cover-submit")).toHaveAttribute("aria-disabled", "true");
    choose(screen.getByTestId("ward-access-cover"));
    // M58 (D-129): the reason is a radio choice (Q36), so it is chosen by pressing one.
    fireEvent.click(within(screen.getByTestId("ward-access-cover-reason")).getAllByRole("radio")[0]!);
    fireEvent.click(screen.getByTestId("ward-access-cover-submit"));
    await act(async () => confirmStepUp());
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Cover given");
    expect(readWardAccessSnapshot().covers).toHaveLength(1);
    // M58 (D-129): the form asks why, and the cover keeps the reason.
    expect(readWardAccessSnapshot().covers[0]?.reason).not.toBeNull();

    // REG-118: choosing the same cover again changes when it ends, never a second identical cover.
    choose(screen.getByTestId("ward-access-cover"));
    fireEvent.change(within(screen.getByTestId("ward-access-cover")).getByLabelText("For"), { target: { value: "8" } });
    fireEvent.click(within(screen.getByTestId("ward-access-cover-reason")).getAllByRole("radio")[0]!);
    expect(screen.getByTestId("ward-access-cover-running")).toHaveTextContent("already running until");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Change end time" })));
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Cover changed");
    expect(readWardAccessSnapshot().covers.map((cover) => cover.until)).toEqual([NOW_ANCHOR + 8 * 60]);

    // A statewide coordinator sees cover given by a ward inside its place, and may end it.
    act(() => setWardAccess({ role: "coordinator", scope: { kind: "statewide" } }));
    // R3 (5 Dec 2026): real tabs; the coordinator's cover list is on Staff access.
    fireEvent.click(screen.getByTestId("ward-settings-jump-access"));
    expect(
      within(screen.getByTestId("ward-access-cover-list")).getByRole("button", { name: "End cover" }),
    ).toBeInTheDocument();
    act(() => setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } }));
    fireEvent.click(screen.getByTestId("ward-settings-jump-you"));
    // REG-118: ending it always asks. The identity check is still fresh here, so it asks nothing more. The
    // coordinator's cover sat in Staff access, so the ward's list is read again in Your desk.
    const list = screen.getByTestId("ward-access-cover-list");
    await act(async () => fireEvent.click(within(list).getByRole("button", { name: "End cover" })));
    await press("Keep cover");
    expect(readWardAccessSnapshot().covers).toHaveLength(1);
    await act(async () => fireEvent.click(within(list).getByRole("button", { name: "End cover" })));
    const ask = (await screen.findByRole("button", { name: "Keep cover" })).closest<HTMLElement>("[role$='dialog']")!;
    await act(async () => fireEvent.click(within(ask).getByRole("button", { name: "End cover" })));
    expect(screen.queryByTestId("ward-step-up")).not.toBeInTheDocument();
    expect(readWardAccessSnapshot().covers).toHaveLength(0);
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Cover ended.");
  });

  it("in the shared workspace reads roles from the server and asks for the password when it says step-up", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    const grants = ["step-up", null];
    const api: SharedAccessApi = {
      listAccess: vi.fn(async () => ({
        memberships: [
          {
            id: "3f1c9a52-8d4e-4b7a-9c2d-1e5f6a7b8c9d",
            actorId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
            role: "executive",
            scope: { kind: "statewide" },
            kind: "role" as const,
            grantedBy: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
            approved: true,
            approvedBy: null,
            minutes: { granted: -60, expires: 1440, lastUsed: -5 },
          },
        ],
        requests: [],
      })),
      listCovers: vi.fn(async () => []),
      listRecordViews: vi.fn(async () => []),
      grantAccess: vi.fn(async () => grants.shift() ?? null),
      revokeAccess: vi.fn(async () => null),
      giveCover: vi.fn(async () => null),
      decideRequest: vi.fn(async () => null),
      breakGlass: vi.fn(async () => null),
    };
    const reauthenticate = vi.fn(async () => {});
    sharedSettings(api, reauthenticate);
    const roles = await screen.findByTestId("ward-access-role-row");
    expect(roles).toHaveTextContent("Account 1a2b3c4d");
    // Polish r2: the app's " · " meta line.
    expect(roles).toHaveTextContent("ends in 1 day · used 5 minutes ago");
    // The server's times are placed once, when the list arrives, so they age with the demo clock.
    act(() => fireEvent.click(screen.getByTestId("test-advance-clock")));
    expect(screen.getByTestId("ward-access-role-row")).not.toHaveTextContent("used 5 minutes ago");
    const grant = screen.getByTestId("ward-access-grant");
    fireEvent.change(within(grant).getByLabelText("Person"), {
      target: { value: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d" },
    });
    chooseGrant();
    fireEvent.click(screen.getByTestId("ward-access-grant-submit"));
    const dialog = await screen.findByTestId("ward-step-up");
    // Form-friction 258: the password box takes focus, and Enter signs in.
    const password = within(dialog).getByLabelText("Password");
    await waitFor(() => expect(password).toHaveFocus());
    fireEvent.change(password, { target: { value: "synthetic-password" } });
    await act(async () => {
      fireEvent.keyDown(password, { key: "Enter" });
    });
    expect(reauthenticate).toHaveBeenCalledWith("synthetic-password");
    expect(api.grantAccess).toHaveBeenCalledTimes(2);
    expect(await screen.findByTestId("ward-access-result")).toHaveTextContent("Given: Account 1a2b3c4d");
    // A change reads the list again.
    expect(api.listAccess).toHaveBeenCalledTimes(2);
  });

  it("makes no change when the password dialog is cancelled while the sign-in is still running", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    const api: SharedAccessApi = {
      // The person's role has ended, so only the known accounts name them (REG-286).
      listAccess: vi.fn(async () => ({
        memberships: [],
        requests: [],
        accounts: [
          { actorId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", role: "ward", scope: { kind: "ward", unitIds: ["x"] } },
        ],
      })),
      listCovers: vi.fn(async () => []),
      listRecordViews: vi.fn(async () => []),
      grantAccess: vi.fn(async () => "step-up" as const),
      revokeAccess: vi.fn(async () => null),
      giveCover: vi.fn(async () => null),
      decideRequest: vi.fn(async () => null),
      breakGlass: vi.fn(async () => null),
    };
    let signedIn = () => {};
    const reauthenticate = vi.fn(() => new Promise<void>((resolve) => (signedIn = resolve)));
    sharedSettings(api, reauthenticate);
    const grant = await screen.findByTestId("ward-access-grant");
    await within(grant).findByRole("option", { name: /^Account 1a2b3c4d/ });
    fireEvent.change(within(grant).getByLabelText("Person"), {
      target: { value: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d" },
    });
    chooseGrant();
    fireEvent.click(screen.getByTestId("ward-access-grant-submit"));
    const dialog = await screen.findByTestId("ward-step-up");
    fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: "synthetic-password" } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Sign in and carry on" }));
    });
    await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" })));
    await act(async () => signedIn());
    expect(api.grantAccess).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("ward-access-result")).toHaveTextContent("Cancelled. Nothing was changed.");
  });

  it("shows the access admin a demo access log, said to be made up, and filters it in the page", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    settings(true);
    // Settings keeps only a link to the log, in Governance.
    expect(screen.getByTestId("ward-access-log-link")).toHaveTextContent("Open in Governance");
    const log = screen.getByTestId("ward-access-log");
    expect(log).toHaveTextContent("Demo only: made-up openings by the demo staff");
    const rows = within(log).getAllByTestId("ward-access-log-row");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toHaveTextContent(
      /Demo staff A, Nurse in charge, FSH Adult Secure\. \w{3} \d+ \w{3}, \d+:\d\d [ap]m, 12 min ago\./,
    );
    fireEvent.change(within(log).getByLabelText("Find a record id or account"), { target: { value: "staff b" } });
    const left = within(log).getAllByTestId("ward-access-log-row");
    expect(left.length).toBeGreaterThan(0);
    for (const row of left) expect(row).toHaveTextContent("Demo staff B");
    fireEvent.change(within(log).getByLabelText("Find a record id or account"), { target: { value: "nobody" } });
    expect(log).toHaveTextContent("No opening matches.");
  });

  it("does not show the access log to a nurse in charge", () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "ward", scope: { kind: "ward", unitIds: ["fsh-adult-secure"] } });
    });
    settings();
    fireEvent.click(screen.getByTestId("ward-settings-jump-you"));
    expect(screen.queryByTestId("ward-access-log")).not.toBeInTheDocument();
  });

  it("in the shared workspace lists the server's record openings by record id, desk and time", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    const api: SharedAccessApi = {
      listAccess: vi.fn(async () => ({ memberships: [], requests: [] })),
      listCovers: vi.fn(async () => []),
      listRecordViews: vi.fn(async () => [
        {
          id: 7,
          actor_id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
          actor_role: "ed",
          actor_scope: { kind: "ed", edId: "fsh-ed" },
          patient_id: "PT-1001",
          surface: "referral",
          minutes: -90,
          break_glass_reason: "transport-safety",
        },
        {
          id: 6,
          actor_id: "9e8d7c6b-5a49-4382-a1b0-c9d8e7f6a5b4",
          actor_role: "coordinator",
          actor_scope: { kind: "statewide" },
          patient_id: "PT-2002",
          surface: "patient",
          minutes: -3,
          break_glass_reason: null,
        },
        {
          id: 5,
          actor_id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
          actor_role: "ed",
          actor_scope: { kind: "ed", edId: "fsh-ed" },
          patient_id: "*",
          surface: "tv",
          minutes: -2,
        },
      ]),
      grantAccess: vi.fn(async () => null),
      revokeAccess: vi.fn(async () => null),
      giveCover: vi.fn(async () => null),
      decideRequest: vi.fn(async () => null),
      breakGlass: vi.fn(async () => null),
    };
    sharedSettings(
      api,
      vi.fn(async () => {}),
      true,
    );
    const log = screen.getByTestId("ward-access-log");
    const rows = await within(log).findAllByTestId("ward-access-log-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("PT-1001, Referral detail");
    expect(rows[0]).toHaveTextContent("Account 1a2b3c4d, ED clinician");
    expect(rows[0]).toHaveTextContent("1 h 30 min ago.");
    expect(rows[1]).toHaveTextContent("PT-2002, Patient record");
    expect(rows[1]).toHaveTextContent(/You, Bed coordinator, Statewide\. \w{3} \d+ \w{3}, \d+:\d\d [ap]m, 3 min ago\./);
    // H-0731: a read the server logged itself names no record.
    expect(rows[2]).toHaveTextContent("TV board sent to this desk");
    expect(rows[2]).not.toHaveTextContent("*");
    // R-FIGS-13 (Josh, 14 Nov 2026): each row says why the record was opened.
    expect(within(rows[0]).getByTestId("ward-access-log-reason")).toHaveTextContent(
      "Reason: Break glass: Transport safety",
    );
    expect(within(rows[1]).getByTestId("ward-access-log-reason")).toHaveTextContent("Reason: Within desk scope");
    expect(within(rows[2]).getByTestId("ward-access-log-reason")).toHaveTextContent(
      "Reason: Reason not sent by the server",
    );
    fireEvent.click(within(log).getByRole("button", { name: /^Break glass/u }));
    expect(within(log).getAllByTestId("ward-access-log-row")).toHaveLength(1);
    expect(within(log).getByTestId("ward-access-log-row")).toHaveTextContent("PT-1001");
    expect(log).not.toHaveTextContent("Demo only");
    expect(api.listRecordViews).toHaveBeenCalledTimes(1);
  });

  it("says plainly when the server would not give the access log", async () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    const api: SharedAccessApi = {
      listAccess: vi.fn(async () => ({ memberships: [], requests: [] })),
      listCovers: vi.fn(async () => []),
      listRecordViews: vi.fn(async () => {
        throw new Error("The record access log is not part of your role");
      }),
      grantAccess: vi.fn(async () => null),
      revokeAccess: vi.fn(async () => null),
      giveCover: vi.fn(async () => null),
      decideRequest: vi.fn(async () => null),
      breakGlass: vi.fn(async () => null),
    };
    sharedSettings(
      api,
      vi.fn(async () => {}),
      true,
    );
    const log = screen.getByTestId("ward-access-log");
    expect(await within(log).findByRole("alert")).toHaveTextContent(
      "The access log could not be read from the server.",
    );
    expect(within(log).queryByTestId("ward-access-log-row")).not.toBeInTheDocument();
  });

  it("tells a step waiting for the password that it was cancelled when a second step asks", async () => {
    const results: StepUpResult[] = [];
    function TwoSteps() {
      const { guard, dialog } = useStepUp();
      const ask = (name: string) => () =>
        void guard(async () => "step-up" as const).then((result) => results.push(`${name}: ${result}`));
      return (
        <>
          <button type="button" onClick={ask("first")}>
            first
          </button>
          <button type="button" onClick={ask("second")}>
            second
          </button>
          {dialog}
        </>
      );
    }
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <StepUpReauthContext.Provider value={async () => {}}>
          <TwoSteps />
        </StepUpReauthContext.Provider>
      </WardFlowProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "first" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "second" })));
    expect(results).toEqual(["first: Cancelled. Nothing was changed."]);
    expect(screen.getByTestId("ward-step-up")).toBeInTheDocument();
  });
});

function renderStepUpPopup(
  run: () => Promise<StepUpResult>,
  reauthenticate: (password: string) => Promise<void>,
  onResult: (result: StepUpResult) => void = () => {},
) {
  function Check() {
    const { guard, dialog } = useStepUp();
    return (
      <>
        <button type="button" onClick={() => void guard(run).then(onResult)}>
          Open protected action
        </button>
        {dialog}
      </>
    );
  }
  render(
    <WardFlowProvider initialNow={NOW_ANCHOR}>
      <StepUpReauthContext.Provider value={reauthenticate}>
        <Check />
      </StepUpReauthContext.Provider>
    </WardFlowProvider>,
  );
}

it("keeps a submitted protected action open until its actual result, without claiming cancellation", async () => {
  let finish!: (result: StepUpResult) => void;
  const action = new Promise<StepUpResult>((resolve) => {
    finish = resolve;
  });
  const run = vi
    .fn<() => Promise<StepUpResult>>()
    .mockResolvedValueOnce("step-up")
    .mockImplementationOnce(() => action);
  const results: StepUpResult[] = [];
  renderStepUpPopup(
    run,
    async () => {},
    (result) => results.push(result),
  );
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-test-password" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign in and carry on" })));
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.keyDown(screen.getByTestId("ward-step-up"), { key: "Escape" });
  expect(screen.getByTestId("ward-step-up")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  expect(results).toEqual([]);
  await act(async () => finish(null));
  expect(results).toEqual([null]);
  expect(screen.queryByTestId("ward-step-up")).toBeNull();
});

it("distinguishes an action error after successful sign-in from a rejected password", async () => {
  const run = vi
    .fn<() => Promise<StepUpResult>>()
    .mockResolvedValueOnce("step-up")
    .mockRejectedValueOnce(new Error("Synthetic action failure"));
  const reauthenticate = vi.fn(async () => {});
  renderStepUpPopup(run, reauthenticate);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  const password = screen.getByLabelText("Password");
  fireEvent.change(password, { target: { value: "synthetic-test-password" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign in and carry on" })));
  expect(reauthenticate).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("alert")).toHaveTextContent("The action could not be confirmed");
  expect(password).not.toHaveAttribute("aria-invalid", "true");
  expect(password).toHaveValue("");
  expect(screen.queryByText("That password was not accepted. Try again.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});

it("keeps a rejected sign-in on the password field and does not run the protected action again", async () => {
  const run = vi.fn<() => Promise<StepUpResult>>().mockResolvedValue("step-up");
  const reauthenticate = vi.fn(async () => {
    throw new Error("Synthetic rejected sign-in");
  });
  renderStepUpPopup(run, reauthenticate);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  const password = screen.getByLabelText("Password");
  fireEvent.change(password, { target: { value: "synthetic-test-password" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign in and carry on" })));
  expect(password).toHaveAttribute("aria-invalid", "true");
  expect(password).toHaveAccessibleDescription(/That password was not accepted/);
  expect(run).toHaveBeenCalledTimes(1);
  expect(password).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});

it("blocks replacement during submission and clears the old action error before a new sign-in", async () => {
  let rejectAction!: (reason: Error) => void;
  const action = new Promise<StepUpResult>((_resolve, reject) => {
    rejectAction = reject;
  });
  const run = vi
    .fn<() => Promise<StepUpResult>>()
    .mockResolvedValueOnce("step-up")
    .mockImplementationOnce(() => action)
    .mockResolvedValue("step-up");
  renderStepUpPopup(run, async () => {});
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-test-password" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign in and carry on" })));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByTestId("ward-step-up")).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  expect(run).toHaveBeenCalledTimes(2);
  await act(async () => rejectAction(new Error("Synthetic late action error")));
  expect(screen.getByRole("alert")).toHaveTextContent("The action could not be confirmed");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open protected action" })));
  expect(screen.getByTestId("ward-step-up")).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveValue("");
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});
