import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ path: "/bedchart", query: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.query),
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, back: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("../src/components/ward-management/shell/ward-phone-push", async (original) => ({
  ...(await original<typeof import("../src/components/ward-management/shell/ward-phone-push")>()),
  releasePhonePush: vi.fn(async () => {}),
}));

import { FrontDoor } from "../src/components/ward-management/front-door/front-door";
import {
  NOT_A_TV_ACCOUNT,
  TV_SETUP_STORAGE_KEY,
  setTvSetup,
} from "../src/components/ward-management/front-door/ward-tv-sign-in";
import { AccessSettings } from "../src/components/ward-management/settings/access-settings";
import { WardIdleLock } from "../src/components/ward-management/shell/ward-access";
import { resetWardAccessStoreForTests, setWardAccess } from "../src/components/ward-management/shell/ward-access-store";
import { setWardFeatureFlagOnDevice } from "../src/components/ward-management/shell/ward-feature-flag-store";
import { WardWorkspaceHost } from "../src/components/ward-management/shell/ward-workspace-host";
import { useWardSupabaseShared } from "../src/components/ward-management/use-ward-supabase-shared";
import type { WardCredentialForm } from "../src/components/ward-management/use-ward-supabase-shared";
import { wardPlaceLookup } from "../src/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "../src/components/ward-management/ward-access-state";
import { CLINICAL_VALUES } from "../src/components/ward-management/ward-clinical-values";
import { WardFlowProvider } from "../src/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import { tvHrefFor, type WardAccess } from "../src/components/ward-management/ward-role-access";
import type { WardSharedConnection } from "../src/components/ward-management/ward-shared-access";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import type { WardBrowserAuthAdapter } from "../src/components/ward-management/ward-supabase-auth";
import { ToastProvider } from "../src/components/wf";

/** A ward's own TV account (D-772): its sign-in, the one screen it gets, and what never locks it. */
const world = seedWardFlowState();
const unit = world.units[0]!;
const tv: WardAccess = { role: "ward", scope: { kind: "tv", unitId: unit.id } };
const nurse: WardAccess = { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } };
const userId = "12345678-1234-1234-1234-123456789abc";

const payloadFor = (access: WardAccess) => ({
  version: 1 as const,
  state: scopeWardFlowState(world, access, { now: NOW_ANCHOR, places: wardPlaceLookup(world.units) }).state,
  dayZero: "2026-10-26T16:00:00Z",
  startedAt: "2026-10-27T02:42:00Z",
});

function form(overrides: Partial<WardCredentialForm> = {}): WardCredentialForm {
  return {
    open: true,
    recovery: false,
    signupAvailable: false,
    busy: false,
    message: null,
    messageKind: null,
    signIn: vi.fn(async () => {}),
    signUp: vi.fn(async () => {}),
    recover: vi.fn(async () => {}),
    updatePassword: vi.fn(async () => {}),
    cancel: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  nav.path = "/bedchart";
  nav.query = "";
  nav.replace.mockClear();
  sessionStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_WARD_TV_SIGN_IN", "on");
});
afterEach(() => {
  cleanup();
  act(() => {
    setTvSetup(false);
    setWardFeatureFlagOnDevice("role-access", null);
    resetWardAccessStoreForTests();
  });
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Set up a ward TV, on the sign-in page", () => {
  it.each(["", "true", "off"])("is not offered while the switch reads %j", (value) => {
    vi.stubEnv("NEXT_PUBLIC_WARD_TV_SIGN_IN", value);
    sessionStorage.setItem(TV_SETUP_STORAGE_KEY, "1");
    render(<FrontDoor form={form()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Set up a ward TV" })).toBeNull();
  });

  it("opens the same sign-in in TV mode, and goes back", () => {
    const controls = form();
    render(<FrontDoor form={controls} />);
    const button = screen.getByRole("button", { name: "Set up a ward TV" });
    expect(button).toHaveAccessibleDescription(
      "Shows one ward's board, read only. It belongs to the ward, not a person, and stays on.",
    );
    fireEvent.click(button);
    expect(screen.getByRole("heading", { level: 1, name: "Set up a ward TV" })).toBeVisible();
    // A TV does not lock, so its page never says it does.
    expect(document.body).not.toHaveTextContent(/Locks (after|when)/);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "tv@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "synthetic-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in this TV" }));
    expect(controls.signIn).toHaveBeenCalledExactlyOnceWith("tv@example.test", "synthetic-password");
    fireEvent.click(screen.getByRole("button", { name: /back/i }));
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    expect(sessionStorage.getItem(TV_SETUP_STORAGE_KEY)).toBeNull();
  });

  it("does not send a second sign-in while one is under way", () => {
    setTvSetup(true);
    const controls = form({ busy: true });
    const { container } = render(<FrontDoor form={controls} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(controls.signIn).not.toHaveBeenCalled();
  });
});

describe("the account that signs in", () => {
  function adapter() {
    let account: string | null = userId;
    const signOut = vi.fn(async () => {
      account = null;
    });
    const auth: WardBrowserAuthAdapter = {
      get userId() {
        return account;
      },
      isRecovery: false,
      accountEmail: "synthetic@example.invalid",
      restore: async () => {},
      signIn: async () => {},
      signUp: async () => {},
      recover: async () => {},
      updatePassword: async () => {},
      reauthenticate: async () => {},
      token: async () => "synthetic-access",
      captureAccessTokenForSignOut: () => null,
      signOut,
      dispose: () => {},
    };
    return { auth, signOut };
  }
  function answer(access: WardAccess) {
    const accessUntil = Date.now() + 120_000;
    const fetcher = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/v1/workspace")
        ? Response.json({
            actorId: userId,
            access,
            accessUntil,
            snapshot: { dataMode: "prototype", revision: 1, now: NOW_ANCHOR, payload: payloadFor(access) },
          })
        : Response.json({}),
    );
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  }
  function hook(auth: WardBrowserAuthAdapter) {
    const boards: boolean[] = [];
    const view = renderHook(() => {
      const connection = useWardSupabaseShared(true, async () => auth);
      boards.push(Boolean(connection.snapshot));
      return connection;
    });
    return { ...view, boards };
  }
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", "supabase");
    vi.stubEnv("NEXT_PUBLIC_WARD_SUPABASE_URL", "https://zakzoemeedfepxcstsou.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_WARD_API_BASE_URL", "https://api.example.test");
  });

  it("signs a person's account straight out in TV mode, before any of its board is drawn", async () => {
    setTvSetup(true);
    const { auth, signOut } = adapter();
    answer(nurse);
    const view = hook(auth);
    await waitFor(() => expect(view.result.current.error).toBe(NOT_A_TV_ACCOUNT));
    expect(signOut).toHaveBeenCalled();
    expect(view.result.current.signedIn).toBe(false);
    expect(view.boards).not.toContain(true);
    // The sign-in page is still the TV's, so the next try is checked too.
    expect(sessionStorage.getItem(TV_SETUP_STORAGE_KEY)).toBe("1");
    view.unmount();
  });

  it("keeps a TV account, leaves TV mode, and asks the server for nothing but the board", async () => {
    setTvSetup(true);
    const { auth, signOut } = adapter();
    const fetcher = answer(tv);
    const view = hook(auth);
    await waitFor(() => expect(view.boards.at(-1)).toBe(true));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(signOut).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(TV_SETUP_STORAGE_KEY)).toBeNull();
    expect(view.result.current.sessionEndsAt).toBeNull();
    const asked = fetcher.mock.calls.map(([input]) => new URL(String(input), "https://x.test").pathname);
    expect(asked.filter((path) => path.startsWith("/v1/") && path !== "/v1/workspace")).toEqual([]);
    view.unmount();
  });

  it("leaves a person's account alone on the ordinary sign-in", async () => {
    const { auth, signOut } = adapter();
    answer(nurse);
    const view = hook(auth);
    await waitFor(() => expect(view.boards.at(-1)).toBe(true));
    expect(signOut).not.toHaveBeenCalled();
    view.unmount();
  });
});

describe("the one screen a TV account gets", () => {
  function connection(access: WardAccess, overrides: Partial<WardSharedConnection> = {}): WardSharedConnection {
    const accessUntil = Date.now() + 86_400_000;
    return {
      enabled: true,
      signedIn: true,
      status: "ready",
      error: null,
      executiveSnapshot: null,
      snapshot: {
        dataMode: "prototype",
        revision: 1,
        accessContext: "b".repeat(64),
        accessUntil,
        now: NOW_ANCHOR,
        payload: payloadFor(access),
      },
      viewEpoch: 1,
      receivedAt: Date.now(),
      access,
      actorId: userId,
      workingAs: "synthetic-role",
      accessUntil,
      sessionEndsAt: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      retry: vi.fn(),
      dispatch: vi.fn(),
      switchRole: vi.fn(),
      pushApi: {
        pushKey: async () => ({ enabled: false }),
        pushStatus: async () => false,
        pushSubscribe: async () => "role",
        pushUnsubscribe: async () => false,
      },
      ...overrides,
    };
  }
  const host = (value: WardSharedConnection) => (
    <WardWorkspaceHost connection={value} executiveChildren={null}>
      <p>The page at this address</p>
      <WardIdleLock />
    </WardWorkspaceHost>
  );

  it.each([
    ["/bedchart", ""],
    ["/bedchart/movements", ""],
    ["/bedchart/settings", ""],
    ["/bedchart/bed-meeting", ""],
    ["/bedchart/bed-meeting", `ward=${world.units[1]!.id}`],
    ["/bedchart/bed-meeting", `ward=${unit.id}&service=South+Metro`],
  ])(
    "goes back to its own ward from %s?%s and never draws the page",
    async (path, query) => {
      nav.path = path;
      nav.query = query;
      render(host(connection(tv)));
      await screen.findByTestId("ward-tv-workspace", undefined, { timeout: 15_000 });
      expect(nav.replace).toHaveBeenCalledWith(tvHrefFor(unit.id));
      expect(screen.queryByText("The page at this address")).toBeNull();
    },
    20_000,
  );

  it("shows that ward's board with Sign out, and no menu, search, picker, lock or way out", async () => {
    const [path, query] = tvHrefFor(unit.id).split("?");
    nav.path = path!;
    nav.query = query!;
    const value = connection(tv);
    render(host(value));
    const screenRoot = await screen.findByTestId("ward-tv-workspace", undefined, { timeout: 15_000 });
    const signOut = await screen.findByTestId("ward-tv-sign-out");
    expect(nav.replace).not.toHaveBeenCalled();
    expect(screenRoot).toHaveTextContent(unit.name.replace(/ \(placeholder\)$/, ""));
    for (const other of world.units.slice(1)) expect(screenRoot.textContent).not.toContain(other.name);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByText(/Leave TV view|Lock as TV|Unlock/)).toBeNull();
    for (const link of within(screenRoot).queryAllByRole("link"))
      expect(link.getAttribute("href")).toMatch(new RegExp(`^${path}\\?.*ward=${unit.id}`));
    fireEvent.click(signOut);
    expect(value.signOut).toHaveBeenCalled();
  }, 20_000);

  it("never idle locks a TV, while a person's desk at the same address is still signed out", async () => {
    // Not the bed meeting TV address, where a person's desk already has no idle lock.
    nav.path = "/bedchart/movements";
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pastLock = (CLINICAL_VALUES.idleLock.value + 5) * 60_000;
    const value = connection(tv);
    render(host(value));
    await screen.findByTestId("ward-tv-workspace", undefined, { timeout: 15_000 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(pastLock);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(value.signOut).not.toHaveBeenCalled();
    expect(screen.getByTestId("ward-tv-workspace")).toBeInTheDocument();
    cleanup();

    const person = connection(nurse);
    render(host(person));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(pastLock);
    });
    expect(person.signOut).toHaveBeenCalled();
  }, 40_000);
});

describe("Staff access", () => {
  const access = () => {
    act(() => {
      setWardFeatureFlagOnDevice("role-access", true);
      setWardAccess({ role: "admin", scope: { kind: "statewide" } });
    });
    render(
      <ToastProvider>
        <WardFlowProvider initialNow={NOW_ANCHOR}>
          <AccessSettings />
        </WardFlowProvider>
      </ToastProvider>,
    );
    return within(screen.getByTestId("ward-access-grant"));
  };

  it("offers Ward TV with one ward at a time, only when switched on", () => {
    const role = access().getByLabelText("Role");
    fireEvent.change(role, { target: { value: "tv" } });
    const places = [...(screen.getByLabelText("Place") as HTMLSelectElement).options].filter((o) => !o.disabled);
    expect(places.map((option) => JSON.parse(option.value))).toEqual(
      world.units.map((each) => ({ kind: "tv", unitId: each.id })),
    );
    cleanup();
    vi.stubEnv("NEXT_PUBLIC_WARD_TV_SIGN_IN", "");
    expect(access().queryByRole("option", { name: "Ward TV" })).toBeNull();
  });
});
