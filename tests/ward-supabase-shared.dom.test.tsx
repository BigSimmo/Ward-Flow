import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useWardShared,
  WardSessionEndingNotice,
  WardSharedAccess,
} from "../src/components/ward-management/ward-shared-access";
import { SIGNED_OUT_NOTICE } from "../src/components/ward-management/front-door/front-door-notice";
import { seedWardFlowStateAt } from "../src/components/ward-management/ward-flow-reducer";
import { SharedWorkspaceClient } from "../src/components/ward-management/ward-shared-client";
import { useWardSupabaseShared } from "../src/components/ward-management/use-ward-supabase-shared";
import type { WardBrowserAuthAdapter } from "../src/components/ward-management/ward-supabase-auth";
import { releasePhonePush } from "../src/components/ward-management/shell/ward-phone-push";
vi.mock("../src/components/ward-management/shell/ward-phone-push", async (original) => {
  const actual = await original<typeof import("../src/components/ward-management/shell/ward-phone-push")>();
  return { ...actual, releasePhonePush: vi.fn(async () => {}) };
});
import {
  ACT_NOW_NOTIFICATIONS_STORAGE_KEY,
  setActNowNotificationPreference,
} from "../src/components/ward-management/shell/ward-act-now-notifications";
import { CLINICAL_VALUES } from "../src/components/ward-management/ward-clinical-values";
import { WARD_AUTH_STORAGE_KEY } from "../src/components/ward-management/ward-supabase-auth";
import { WARD_RECOVERY_VERIFIER_KEY } from "../src/components/ward-management/ward-auth-link";
const user = { id: "12345678-1234-1234-1234-123456789abc" };

function mutableAuth() {
  let account: string | null = user.id;
  const adapter: WardBrowserAuthAdapter = {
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
    signOut: async () => {
      account = null;
    },
    dispose: () => {},
  };
  return {
    adapter,
    replace: (id: string | null) => {
      account = id;
    },
  };
}
function Probe({ enabled = true }: { enabled?: boolean }) {
  const connection = useWardShared(enabled);
  return (
    <WardSharedAccess connection={connection}>
      <p>Workspace contents</p>
    </WardSharedAccess>
  );
}
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", "supabase");
  vi.stubEnv("NEXT_PUBLIC_WARD_SUPABASE_URL", "https://zakzoemeedfepxcstsou.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_WARD_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_WARD_API_BASE_URL", "https://api.example.test");
  sessionStorage.clear();
  localStorage.removeItem(WARD_RECOVERY_VERIFIER_KEY);
  window.history.replaceState({}, "", "/bedchart");
});
/** A stand-in for the app badge API, removed again by the caller. */
function stubAppBadge() {
  const clearAppBadge = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, "clearAppBadge", { value: clearAppBadge, configurable: true });
  return clearAppBadge;
}
afterEach(() => {
  Reflect.deleteProperty(navigator, "clearAppBadge");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.removeItem(WARD_RECOVERY_VERIFIER_KEY);
});
describe("Supabase shared sign-in", () => {
  it.each(["operational", "executive"] as const)(
    "hides the %s holder in the first render after Auth account replacement",
    async (kind) => {
      const auth = mutableAuth();
      const state = seedWardFlowStateAt(0);
      const access = { role: kind === "executive" ? "executive" : "coordinator", scope: { kind: "statewide" } };
      const until = Date.now() + 120_000;
      const aggregate =
        kind === "executive"
          ? await (async () => {
              const { projectExecutiveReportingFoundation } =
                await import("../src/components/ward-management/statistics/executive-statistics-projector");
              const { wardPlaceLookup } = await import("../src/components/ward-management/ward-access-places");
              return projectExecutiveReportingFoundation(
                state,
                { role: "executive", scope: { kind: "statewide" } },
                {
                  now: 642,
                  dayZero: "2026-10-24T00:00:00Z",
                  startedAt: "2026-10-24T00:00:00Z",
                  places: wardPlaceLookup(state.units),
                },
              );
            })()
          : null;
      const snapshot = aggregate
        ? {
            kind: "executive-aggregate",
            dataMode: "prototype",
            actorId: user.id,
            revision: 1,
            accessContext: "a".repeat(64),
            accessUntil: until,
            now: 642,
            report: aggregate,
            demoControls: false,
          }
        : {
            dataMode: "prototype",
            revision: 1,
            now: 642,
            payload: { version: 1, state, dayZero: "2026-10-24T00:00:00Z", startedAt: "2026-10-24T00:00:00Z" },
          };
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ actorId: user.id, access, accessUntil: until, snapshot })),
      );
      const renders: boolean[] = [];
      const hook = renderHook(() => {
        const connection = useWardSupabaseShared(true, async () => auth.adapter);
        renders.push(Boolean(connection.snapshot || connection.executiveSnapshot));
        return connection;
      });
      // connect() publishes an empty "ready" view before the first read lands, so wait for the
      // published snapshot itself, not only the status (this flaked on CI unit shard 2, 1 Nov).
      await waitFor(() => expect(renders.at(-1)).toBe(true));
      expect(hook.result.current.status).toBe("ready");
      auth.replace("replacement-synthetic-account");
      const before = renders.length;
      hook.rerender();
      expect(renders.slice(before)).toEqual([false]);
      expect(hook.result.current.snapshot).toBeNull();
      expect(hook.result.current.executiveSnapshot).toBeNull();
      hook.unmount();
    },
    20_000,
  );

  it("refuses a real authenticated workspace response without actual role metadata", async () => {
    const auth = mutableAuth();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          actorId: user.id,
          snapshot: {
            dataMode: "prototype",
            revision: 1,
            now: 642,
            payload: {
              version: 1,
              state: seedWardFlowStateAt(0),
              dayZero: "2026-10-24T00:00:00Z",
              startedAt: "2026-10-24T00:00:00Z",
            },
          },
        }),
      ),
    );
    const hook = renderHook(() => useWardSupabaseShared(true, async () => auth.adapter));
    await waitFor(() => expect(hook.result.current.status).toBe("unavailable"));
    expect(hook.result.current.snapshot).toBeNull();
    expect(hook.result.current.executiveSnapshot).toBeNull();
    hook.unmount();
  });

  it("clears the rendered holder when Auth changes during an in-flight poll", async () => {
    const auth = mutableAuth();
    const body = {
      actorId: user.id,
      access: { role: "coordinator", scope: { kind: "statewide" } },
      snapshot: {
        dataMode: "prototype",
        revision: 1,
        now: 642,
        payload: {
          version: 1,
          state: seedWardFlowStateAt(0),
          dayZero: "2026-10-24T00:00:00Z",
          startedAt: "2026-10-24T00:00:00Z",
        },
      },
    };
    let finish!: (response: Response) => void;
    let reads = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).includes("/v1/workspace?") && ++reads === 1)
          return new Promise<Response>((resolve) => {
            finish = resolve;
          });
        return Response.json(body);
      }),
    );
    const hook = renderHook(() => useWardSupabaseShared(true, async () => auth.adapter));
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    await act(async () => {
      const pending = hook.result.current.client.current!.refresh();
      await waitFor(() => expect(finish).toBeDefined());
      auth.replace("replacement-synthetic-account");
      finish(Response.json(body));
      await pending;
    });
    expect(hook.result.current.snapshot).toBeNull();
    expect(hook.result.current.executiveSnapshot).toBeNull();
    expect(hook.result.current.status).toBe("unavailable");
    expect(hook.result.current.client.current).toBeNull();
    hook.unmount();
  });

  it.each(["entra", "supabase"])("makes no Auth, workspace or storage requests in %s demo", (provider) => {
    vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", provider);
    sessionStorage.setItem(WARD_AUTH_STORAGE_KEY, JSON.stringify({ access_token: "synthetic-expired-session" }));
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const get = vi.spyOn(Storage.prototype, "getItem");
    render(<Probe enabled={false} />);
    expect(screen.getByText("Workspace contents")).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });
  it("opens credentials using the existing sign-in action and clears password on submit", async () => {
    const fetcher = vi.fn(async () => Response.json({}, { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    render(<Probe />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "synthetic@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "private-password" } });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/ }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
    expect(screen.queryByText("Workspace contents")).toBeNull();
  });
  it.each(["#error=access_denied&error_code=otp_expired&type=recovery", "#type=recovery&access_token=incomplete"])(
    "keeps sign-in usable after an invalid recovery link %s",
    async (fragment) => {
      window.history.replaceState({}, "", "/bedchart" + fragment);
      const fetcher = vi.fn(async () => Response.json({}, { status: 400 }));
      vi.stubGlobal("fetch", fetcher);
      render(<Probe />);
      expect(await screen.findByText(/recovery link is invalid or expired/i)).toBeInTheDocument();
      expect(window.location.hash).toBe("");
      fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "synthetic@example.invalid" } });
      fireEvent.change(screen.getByLabelText("Password"), { target: { value: "private-password" } });
      fireEvent.click(screen.getByRole("button", { name: /^Sign in$/ }));
      await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    },
  );
  it.each(["#error=access_denied&error_code=otp_expired&type=recovery", "#type=recovery&access_token=incomplete"])(
    "keeps recovery and nominated signup usable after an invalid link %s",
    async (fragment) => {
      vi.stubEnv("NEXT_PUBLIC_WARD_COORDINATOR_EMAIL", "nominated@example.invalid");
      vi.stubEnv("NEXT_PUBLIC_WARD_OPEN_SIGNUP", "true");
      window.history.replaceState({}, "", "/bedchart" + fragment);
      const fetcher = vi.fn<typeof fetch>(async () => Response.json({}));
      vi.stubGlobal("fetch", fetcher);
      render(<Probe />);
      expect(await screen.findByText(/recovery link is invalid or expired/i)).toBeInTheDocument();
      expect(window.location.hash).toBe("");
      expect(fetcher).not.toHaveBeenCalled();
      fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "nominated@example.invalid" } });
      fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
      expect(screen.getByLabelText("Email")).toHaveValue("nominated@example.invalid");
      fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
      await screen.findByRole("heading", { name: "Check your email" });
      expect(String(fetcher.mock.calls[0][0])).toContain("/recover?redirect_to=");
      fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
      fireEvent.click(screen.getByRole("button", { name: "Create a BedChart account" }));
      fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nominated@example.invalid" } });
      fireEvent.change(screen.getByLabelText("New password"), { target: { value: "synthetic-password" } });
      fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "synthetic-password" } });
      fireEvent.click(screen.getByRole("button", { name: "Create account" }));
      await screen.findByText(/Check your email and confirm/i);
      expect(String(fetcher.mock.calls[1][0])).toContain("/signup?redirect_to=");
      expect(fetcher.mock.calls.some(([url]) => String(url).includes("/v1/workspace"))).toBe(false);
      expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
    },
  );
  it("hides Create account while open sign-up is off, even with a coordinator email (H-0038)", async () => {
    vi.stubEnv("NEXT_PUBLIC_WARD_COORDINATOR_EMAIL", "nominated@example.invalid");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({}, { status: 400 })),
    );
    render(<Probe />);
    expect(await screen.findByRole("button", { name: /^Sign in$/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create a BedChart account" })).toBeNull();
  });
  it("still offers sign-in when the browser blocks session storage (H-0305)", async () => {
    const fetcher = vi.fn(async () => Response.json({}, { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    const refuse = () => {
      throw new DOMException("Storage blocked", "SecurityError");
    };
    // A blocking browser throws on reaching window.sessionStorage itself, not only on its methods.
    const real = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: refuse });
    try {
      render(<Probe />);
      fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "synthetic@example.invalid" } });
      fireEvent.change(screen.getByLabelText("Password"), { target: { value: "private-password" } });
      fireEvent.click(screen.getByRole("button", { name: /^Sign in$/ }));
      await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    } finally {
      Object.defineProperty(window, "sessionStorage", real);
    }
  });
  it("uses the same trimmed provider selector as the CSP and defaults blank to Supabase", async () => {
    for (const selector of [" supabase ", ""]) {
      vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", selector);
      const fetcher = vi.fn();
      vi.stubGlobal("fetch", fetcher);
      const { unmount } = render(<Probe />);
      expect(await screen.findByRole("button", { name: /^Sign in$/ })).toBeEnabled();
      expect(fetcher).not.toHaveBeenCalled();
      unmount();
    }
  });
  it.each(["entra", "unknown-provider"])("rejects the %s provider without restoring a session", async (provider) => {
    vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", provider);
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const get = vi.spyOn(Storage.prototype, "getItem");
    render(<Probe />);
    expect(await screen.findByText("Shared sign-in configuration is unavailable.")).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByText("Workspace contents")).toBeNull();
  });
  it("refuses the old implicit recovery fragment without signing in (SEC-2)", async () => {
    window.history.replaceState(
      {},
      "",
      "/bedchart#type=recovery&access_token=access&refresh_token=refresh&expires_in=3600",
    );
    const fetcher = vi.fn(async () => Response.json({}, { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    render(<Probe />);
    expect(await screen.findByText(/recovery link is invalid or expired/i)).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(fetcher).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Set a new password" })).toBeNull();
    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
  });
  it("does not sign in with a recovery code opened on another device or browser (SEC-2)", async () => {
    window.history.replaceState({}, "", "/bedchart?code=synthetic-code");
    const fetcher = vi.fn(async () => Response.json({}, { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    render(<Probe />);
    expect(
      await screen.findByText(
        "Open this link on the device and browser where you asked for it, or ask for a new link here.",
      ),
    ).toBeInTheDocument();
    expect(window.location.search).toBe("");
    expect(fetcher).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Set a new password" })).toBeNull();
    // The sign-in screen can still ask for a new link here.
    expect(await screen.findByRole("button", { name: "Forgot password?" })).toBeInTheDocument();
  });
  it("exchanges a PKCE recovery code, erases it and cannot enter workspace before password update", async () => {
    // SEC-2: the browser that asked for the link holds the verifier.
    const verifier = "s".repeat(64);
    localStorage.setItem(WARD_RECOVERY_VERIFIER_KEY, JSON.stringify({ verifier, createdAt: Date.now() }));
    window.history.replaceState({}, "", "/bedchart?code=synthetic-code");
    let complete!: (response: Response) => void;
    const calls: string[] = [];
    let exchange: unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init) => {
        calls.push(String(url));
        if (init?.method === "PUT")
          return new Promise<Response>((r) => {
            complete = r;
          });
        if (String(url).includes("grant_type=pkce")) {
          exchange = JSON.parse(String(init?.body));
          return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 });
        }
        if (String(url).endsWith("/user")) return Response.json({ ...user, email: "coordinator@example.test" });
        return Response.json({}, { status: 503 });
      }),
    );
    render(<Probe />);
    await screen.findByRole("heading", { name: "Set a new password" });
    expect(window.location.search).toBe("");
    expect(exchange).toEqual({ auth_code: "synthetic-code", code_verifier: verifier });
    expect(localStorage.getItem(WARD_RECOVERY_VERIFIER_KEY)).toBeNull();
    // Fresh audit X-1: the recovery screen names the account the link signs in to.
    expect(screen.getByTestId("ward-recovery-account")).toHaveTextContent(
      "This link is for coordinator@example.test. If that is not your account, choose Cancel.",
    );
    expect(calls.some((url) => url.includes("/v1/workspace"))).toBe(false);
    expect(screen.queryByText("Workspace contents")).toBeNull();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-password" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and sign in" }));
    await waitFor(() => expect(complete).toBeDefined());
    expect(calls.some((url) => url.includes("/v1/workspace"))).toBe(false);
    await act(async () => {
      complete(Response.json(user));
    });
    await waitFor(() => expect(calls.some((url) => url.includes("/v1/workspace"))).toBe(true));
    expect(JSON.parse(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)!).recovery).toBe(false);
  });
});

it("keeps signup confirmation tokens out of workspace and storage", async () => {
  window.history.replaceState({}, "", "/bedchart#type=signup&access_token=confirmation&refresh_token=confirmation");
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<Probe />);
  await screen.findByRole("heading", { name: "Sign in" });
  expect(window.location.hash).toBe("");
  expect(fetcher).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
  expect(screen.queryByText("Workspace contents")).toBeNull();
});

it("disposes the old provider and starts without its signed-in state", async () => {
  const snapshot = {
    dataMode: "prototype",
    revision: 1,
    now: 642,
    payload: {
      version: 1,
      state: seedWardFlowStateAt(0),
      dayZero: "2026-10-07T00:00:00Z",
      startedAt: "2026-10-07T10:00:00Z",
    },
  };
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    Response.json(
      String(url).includes("/v1/workspace")
        ? { snapshot, actorId: user.id, access: { role: "coordinator", scope: { kind: "statewide" } } }
        : String(url).endsWith("/user")
          ? user
          : { access_token: "synthetic-access", refresh_token: "synthetic-refresh", expires_in: 3600 },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  const { result, rerender } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "synthetic-password");
  });
  expect(result.current.snapshot).not.toBeNull();
  const old = result.current;
  const dispose = vi.spyOn(SharedWorkspaceClient.prototype, "dispose");
  vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", "unknown-provider");
  rerender();
  expect(dispose).toHaveBeenCalledOnce();
  expect(result.current.snapshot).toBeNull();
  const calls = fetcher.mock.calls.length;
  old.dispatch({ type: "REQUEST_CAPACITY_REFRESH", role: "coordinator", now: 642, unitId: "synthetic" });
  old.retry();
  expect(fetcher).toHaveBeenCalledTimes(calls);
  sessionStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_WARD_AUTH_PROVIDER", "supabase");
  rerender();
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current.snapshot).toBeNull();
  expect(result.current.signedIn).toBe(false);
});

it("disposes the board immediately while phone cleanup is unresolved", async () => {
  let release!: (value: void) => void;
  let cleanupApi!: Parameters<typeof releasePhonePush>[0];
  vi.mocked(releasePhonePush).mockImplementation((api) => {
    cleanupApi = api;
    return new Promise<void>((resolve) => {
      release = resolve;
    });
  });
  const snapshot = {
    dataMode: "prototype",
    revision: 1,
    now: 642,
    payload: {
      version: 1,
      state: seedWardFlowStateAt(0),
      dayZero: "2026-10-07T00:00:00Z",
      startedAt: "2026-10-07T10:00:00Z",
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) =>
      String(url).includes("/v1/workspace")
        ? Response.json({ snapshot, actorId: user.id, access: { role: "coordinator", scope: { kind: "statewide" } } })
        : String(url).endsWith("/user")
          ? Response.json(user)
          : String(url).includes("/logout")
            ? new Response(null, { status: 204 })
            : Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, user }),
    ),
  );
  const dispose = vi.spyOn(SharedWorkspaceClient.prototype, "dispose");
  const { result } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
  });
  expect(result.current.snapshot).not.toBeNull();
  dispose.mockClear();
  act(() => {
    result.current.signOut();
    expect(dispose).toHaveBeenCalled();
  });
  expect(result.current.snapshot).toBeNull();
  expect(result.current.signedIn).toBe(false);
  expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
  expect(release).toBeDefined();
  await cleanupApi.pushUnsubscribe("synthetic-endpoint");
  const fetcher = vi.mocked(fetch);
  const cleanupCall = fetcher.mock.calls.find(([url]) => String(url).endsWith("/push-unsubscribe"));
  expect((cleanupCall?.[1]?.headers as Record<string, string>)?.authorization).toBe("Bearer access");
  await act(async () => {
    release();
  });
  vi.mocked(releasePhonePush).mockResolvedValue();
});
it("treats a rejected password as a form answer, not a sign-in outage", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({}, { status: 400 })),
  );
  const { result } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "wrong-password");
  });
  expect(result.current.status).toBe("ready");
  expect(result.current.error ?? null).toBeNull();
});
it("keeps a deliberate sign-out quiet when remote logout fails", async () => {
  vi.mocked(releasePhonePush).mockResolvedValue();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) =>
      String(url).includes("/v1/workspace")
        ? Response.json({ snapshot: null }, { status: 503 })
        : String(url).endsWith("/user")
          ? Response.json(user)
          : String(url).includes("/logout")
            ? Promise.reject(new TypeError("offline"))
            : Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, user }),
    ),
  );
  const { result } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
  });
  const clearAppBadge = stubAppBadge();
  await act(async () => {
    result.current.signOut();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  // The act-now count on the app icon goes with the account, so a shared phone never shows it.
  expect(clearAppBadge).toHaveBeenCalled();
  expect(result.current.signedIn).toBe(false);
  expect(result.current.status).not.toBe("unavailable");
  expect(result.current.error ?? null).toBeNull();
  // The sign-in screen says so, with the shared computer reminder, without reading as a fault.
  expect(result.current.farewell).toBe(SIGNED_OUT_NOTICE);
  expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
});
it("keeps a reloaded record address, query and fragment when no sign-out return is remembered", async () => {
  const auth = mutableAuth();
  const state = seedWardFlowStateAt(0);
  const access = { role: "coordinator", scope: { kind: "statewide" } };
  const snapshot = {
    dataMode: "prototype",
    revision: 1,
    now: 642,
    payload: { version: 1, state, dayZero: "2026-10-24T00:00:00Z", startedAt: "2026-10-24T00:00:00Z" },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ actorId: user.id, access, accessUntil: Date.now() + 120_000, snapshot })),
  );
  const loaded = "/bedchart/people/PT-SYNTHETIC?tab=history#timeline";
  window.history.replaceState({}, "", loaded);
  const replace = vi.spyOn(window.history, "replaceState");
  const hook = renderHook(() => useWardSupabaseShared(true, async () => auth.adapter));
  await waitFor(() => expect(hook.result.current.snapshot).toBeTruthy());
  // The landing check imports its helpers lazily, so give it time to run.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(replace).not.toHaveBeenCalled();
  expect(window.location.pathname + window.location.search + window.location.hash).toBe(loaded);
  hook.unmount();
});
it("stops polling and signs out the view when the workspace refuses access", async () => {
  const fetcher = vi.fn(async (url: string | URL | Request) =>
    String(url).includes("/v1/workspace")
      ? Response.json({ error: "Origin not allowed" }, { status: 403 })
      : String(url).endsWith("/user")
        ? Response.json(user)
        : Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, user }),
  );
  vi.stubGlobal("fetch", fetcher);
  const interval = vi.spyOn(globalThis, "setTimeout");
  const clearAppBadge = stubAppBadge();
  const { result } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
  });
  expect(result.current.status).toBe("not-authorised");
  expect(clearAppBadge).toHaveBeenCalled();
  // Audit 24-3 SV-6: the server's own reason.
  expect(result.current.error).toBe("Origin not allowed");
  expect(result.current.signedIn).toBe(false);
  expect(interval.mock.calls.some(([, ms]) => ms === 3000)).toBe(false);
  const workspaceCalls = fetcher.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("/v1/workspace"));
  // One refused read, no polling, and at most one request asking the server to end the sign-in.
  expect(workspaceCalls.filter((url) => !url.endsWith("/v1/workspace/sign-out"))).toHaveLength(1);
  expect(workspaceCalls.filter((url) => url.endsWith("/v1/workspace/sign-out")).length).toBeLessThanOrEqual(1);
  expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
});
it("turns this device's phone alerts off when the session limit signs the person out", async () => {
  let revoked: boolean | undefined;
  vi.mocked(releasePhonePush).mockImplementation(async (api) => {
    revoked = await api.pushUnsubscribe("synthetic-endpoint");
  });
  const fetcher = vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(async (url) =>
    String(url).endsWith("/push-unsubscribe")
      ? Response.json({ subscribed: false, revoked: true })
      : String(url).includes("/v1/workspace")
        ? Response.json({ code: "session-limit", error: "Signed out after 12 hours." }, { status: 401 })
        : String(url).endsWith("/user")
          ? Response.json(user)
          : String(url).includes("/logout")
            ? new Response(null, { status: 204 })
            : Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, user }),
  );
  vi.stubGlobal("fetch", fetcher);
  const { result } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
  });
  expect(result.current.status).toBe("not-authorised");
  expect(result.current.error).toBe("Signed out after 12 hours.");
  expect(result.current.signedIn).toBe(false);
  await waitFor(() => expect(revoked).toBe(true));
  const cleanupCall = fetcher.mock.calls.find(([url]) => String(url).endsWith("/push-unsubscribe"));
  expect((cleanupCall?.[1]?.headers as Record<string, string>)?.authorization).toBe("Bearer access");
  vi.mocked(releasePhonePush).mockResolvedValue();
});
/** Signs in to a working shared board, holding its three-second and one-minute timers to fire by hand. */
async function signedInBoard() {
  const snapshot = {
    dataMode: "prototype",
    revision: 1,
    now: 642,
    payload: {
      version: 1,
      state: seedWardFlowStateAt(0),
      dayZero: "2026-10-07T00:00:00Z",
      startedAt: "2026-10-07T10:00:00Z",
    },
  };
  const fetcher = vi.fn(async (url: string | URL | Request) =>
    String(url).includes("/v1/workspace")
      ? Response.json({ snapshot, actorId: user.id, access: { role: "coordinator", scope: { kind: "statewide" } } })
      : String(url).endsWith("/user")
        ? Response.json(user)
        : Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, user }),
  );
  vi.stubGlobal("fetch", fetcher);
  const realSetTimeout = globalThis.setTimeout;
  const ticks: Partial<Record<number, () => void>> = {};
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: TimerHandler, ms?: number) => {
    if ((ms === 3_000 || ms === 60_000) && typeof fn === "function") {
      ticks[ms] = fn as () => void;
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }
    return realSetTimeout(fn, ms);
  }) as typeof setTimeout);
  const { result, unmount } = renderHook(() => useWardShared(true));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  await act(async () => {
    await result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
  });
  expect(ticks[3_000]).toBeDefined();
  const reads = () => fetcher.mock.calls.filter(([url]) => String(url).includes("/v1/workspace")).length;
  expect(reads()).toBe(1);
  return { ticks, reads, unmount };
}
it("pauses 3-second polling while document is hidden and refreshes immediately when visible", async () => {
  const { ticks, reads, unmount } = await signedInBoard();
  const visibilitySpy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  await act(async () => {
    ticks[3_000]!();
  });
  expect(reads()).toBe(1);

  visibilitySpy.mockReturnValue("visible");
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitFor(() => expect(reads()).toBe(2));
  unmount();
});
// D-300 item 15 (R2-46-05): the timer's own test passes its own cadence, so this holds that the app asks for it.
it("with desktop alerts on, keeps reading once a minute while the tab is hidden", async () => {
  setActNowNotificationPreference(true);
  try {
    const { ticks, reads, unmount } = await signedInBoard();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    delete ticks[60_000];
    await act(async () => {
      ticks[3_000]!();
    });
    await waitFor(() => expect(reads()).toBe(2));
    await waitFor(() => expect(ticks[60_000]).toBeDefined());
    await act(async () => {
      ticks[60_000]!();
    });
    await waitFor(() => expect(reads()).toBe(3));
    unmount();
  } finally {
    setActNowNotificationPreference(false);
    localStorage.removeItem(ACT_NOW_NOTIFICATIONS_STORAGE_KEY);
  }
});
describe("sign-out across tabs and the session limit (Audit 5 PS-08, Audit 4 A4-05, A4-06)", () => {
  const channels: { posted: unknown[]; onmessage: ((event: { data: unknown }) => void) | null }[] = [];
  const startedAt = 1_790_000_000; // seconds, the token's first sign-in factor
  const payload = btoa(JSON.stringify({ amr: [{ method: "password", timestamp: startedAt }] })).replace(/=+$/, "");
  const access = `header.${payload}.signature`;
  async function signedIn(serverAheadMs?: number) {
    channels.length = 0;
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        posted: unknown[] = [];
        onmessage: ((event: { data: unknown }) => void) | null = null;
        constructor() {
          channels.push(this);
        }
        postMessage(data: unknown) {
          this.posted.push(data);
        }
        close() {}
      },
    );
    vi.mocked(releasePhonePush).mockResolvedValue();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        String(url).includes("/v1/workspace")
          ? Response.json(
              serverAheadMs === undefined
                ? { snapshot: null }
                : { snapshot: null, serverTime: Date.now() + serverAheadMs },
              { status: 503 },
            )
          : String(url).endsWith("/user")
            ? Response.json(user)
            : String(url).includes("/logout")
              ? Response.json({})
              : Response.json({ access_token: access, refresh_token: "refresh", expires_in: 3600, user }),
      ),
    );
    const hook = renderHook(() => useWardShared(true));
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    await act(async () => {
      await hook.result.current.credentials!.signIn("synthetic@example.invalid", "private-password");
    });
    return hook;
  }

  it("tells every other tab when a person signs out on purpose", async () => {
    const { result } = await signedIn();
    await act(async () => {
      result.current.signOut();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(channels[0].posted).toEqual(["signed-out"]);
  });

  it("signs this tab out, says why and stays quiet, when another tab signs out", async () => {
    const { result } = await signedIn();
    await act(async () => {
      channels[0].onmessage?.({ data: "signed-out" });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.signedIn).toBe(false);
    expect(result.current.error).toBe("Signed out in another BedChart tab. Sign in again to carry on.");
    expect(channels[0].posted).toEqual([]);
    expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
  });

  it("an idle sign-out with a reason stays in this tab", async () => {
    const { result } = await signedIn();
    // TE-08: fake time runs the 250 ms wait for another tab's answer to its end, then lets the
    // sign-out that follows finish, instead of hoping a 300 ms real sleep is long enough.
    vi.useFakeTimers();
    try {
      await act(async () => {
        result.current.signOut("Signed out after 15 minutes without use. Sign in again to carry on.");
        // No other tab answers its question within the wait (audit 24-3 SM-1).
        await vi.advanceTimersByTimeAsync(300);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(channels[0].posted).not.toContain("signed-out");
    expect(result.current.error).toBe("Signed out after 15 minutes without use. Sign in again to carry on.");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/logout"))).toBe(true);
  });

  it("keeps the shared session when another tab on this sign-in is in use (audit 24-3 SM-1)", async () => {
    const { result } = await signedIn();
    await act(async () => {
      result.current.signOut("Signed out after 15 minutes without use. Sign in again to carry on.");
      const { ask } = channels[0].posted[0] as { ask: string };
      channels[0].onmessage?.({ data: { inUse: ask } });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.signedIn).toBe(false);
    expect(result.current.error).toBe("Signed out after 15 minutes without use. Sign in again to carry on.");
    expect(channels[0].posted).not.toContain("signed-out");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/logout"))).toBe(false);
    expect(sessionStorage.getItem(WARD_AUTH_STORAGE_KEY)).toBeNull();
  });

  it("says it is in use only for the same sign-in, used within the idle time (audit 24-3 SM-1)", async () => {
    await signedIn();
    channels[0].onmessage?.({ data: { ask: "a", userId: user.id, within: 60_000 } });
    channels[0].onmessage?.({ data: { ask: "b", userId: "someone-else", within: 60_000 } });
    channels[0].onmessage?.({ data: { ask: "c", userId: user.id, within: 0 } });
    expect(channels[0].posted).toEqual([{ inUse: "a" }]);
  });

  it("knows when the sign-in reaches the session limit, from the token's first sign-in", async () => {
    const { result } = await signedIn();
    await waitFor(() =>
      expect(result.current.sessionEndsAt).toBe(startedAt * 1000 + CLINICAL_VALUES.sessionLimit.value * 3_600_000),
    );
  });

  it("moves the session limit onto this device's clock when the server's clock differs (time audit C2)", async () => {
    // The server's clock is ten minutes ahead of this device's, so the limit comes ten minutes
    // sooner here, as TC2-05 does for the access deadline. An answer without `serverTime` is above.
    const { result } = await signedIn(10 * 60_000);
    const serverEnd = startedAt * 1000 + CLINICAL_VALUES.sessionLimit.value * 3_600_000;
    await waitFor(() => expect(result.current.sessionEndsAt).not.toBeNull());
    expect(result.current.sessionEndsAt).toBeGreaterThan(serverEnd - 10 * 60_000 - 1_000);
    expect(result.current.sessionEndsAt).toBeLessThanOrEqual(serverEnd - 10 * 60_000 + 1_000);
  });
});

it("warns ten minutes before the session limit, and not before (A4-05)", () => {
  const { rerender } = render(<WardSessionEndingNotice endsAt={Date.now() + 11 * 60_000} />);
  expect(screen.queryByTestId("ward-session-ending")).toBeNull();
  rerender(<WardSessionEndingNotice endsAt={Date.now() + 9 * 60_000} />);
  expect(screen.getByRole("alert")).toHaveTextContent(/You will be signed out at .*12-hour sign-in limit/);
});

it("gives the sign-out time on the am/pm clock (item 13, Josh, 14 Nov 2026, replacing design audit W3)", () => {
  // 8:00 pm Perth (UTC+8) on a fixed synthetic day, five minutes away.
  const endsAt = Date.parse("2026-11-05T12:00:00Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(endsAt - 5 * 60_000);
  try {
    render(<WardSessionEndingNotice endsAt={endsAt} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/signed out at 8:00 pm,/);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/20:00/);
  } finally {
    vi.useRealTimers();
  }
});
