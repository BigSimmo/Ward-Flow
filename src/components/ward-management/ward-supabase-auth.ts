/** Thin adapter for the Supabase Auth REST contract: https://github.com/supabase/auth/blob/master/openapi.yaml. */
const WARD_SUPABASE_ORIGIN = "https://zakzoemeedfepxcstsou.supabase.co";
import {
  WARD_AUTH_BUSY_MESSAGE,
  WARD_AUTH_STORAGE_KEY,
  WARD_RECOVERY_LINK_INVALID,
  WARD_RECOVERY_VERIFIER_KEY,
  WardAuthError,
  consumeRecoveryLink,
  type WardAuthSession,
  type WardAuthUser,
  type WardRecoveryLink,
} from "./ward-auth-link";

export { WARD_AUTH_BUSY_MESSAGE, WARD_AUTH_STORAGE_KEY, WardAuthError, consumeRecoveryLink };
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
/** SEC-2: a PKCE code verifier (RFC 7636): 48 random bytes, 64 base64url characters. */
export function createPkceVerifier(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(48)));
}
/** The SHA-256 PKCE code challenge for a verifier (RFC 7636). */
export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}
type User = WardAuthUser;
type Session = WardAuthSession;
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/**
 * H-0044: what this tab keeps in session storage so a reload stays signed in. The access token
 * (the key that opens the workspace) lives in memory only; a reload swaps the refresh token for a
 * fresh one. The refresh token stays readable here because the backend is on another site, so an
 * HttpOnly cookie for it would not reach the backend (see the H-0044 design note).
 */
type SavedSession = Pick<Session, "refresh_token" | "recovery" | "user">;
/** Reads a saved session. Rows written before H-0044 also carry an access token: it is ignored. */
function readSavedSession(parsed: unknown): Session | null {
  if (!parsed || typeof parsed !== "object") return null;
  const row = parsed as Record<string, unknown>;
  const user = row.user;
  const userId = user && typeof user === "object" ? (user as Record<string, unknown>).id : undefined;
  if (
    typeof row.refresh_token !== "string" ||
    row.refresh_token.length === 0 ||
    typeof row.recovery !== "boolean" ||
    (!row.recovery && (typeof userId !== "string" || userId.length === 0))
  )
    return null;
  return {
    // No access token yet: an expiry of 0 makes the next use refresh first.
    access_token: "",
    refresh_token: row.refresh_token,
    expiresAt: 0,
    recovery: row.recovery,
    ...(typeof userId === "string" && userId ? { user: { id: userId } } : {}),
  };
}
export type WardBrowserAuthAdapter = {
  readonly isRecovery: boolean;
  readonly userId: string | null;
  /** The signed-in account's email, from the provider's own answer. Memory only. */
  readonly accountEmail: string | null;
  /** True while this tab's sign-in is held in memory only because the browser refused to store it. */
  readonly storageLost?: boolean;
  reauthenticate(password: string): Promise<void>;
  restore(recovery?: WardRecoveryLink | null): Promise<void>;
  signUp(email: string, password: string, redirectTo?: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  token(options?: { refresh?: boolean }): Promise<string>;
  recover(email: string, redirectTo: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  captureAccessTokenForSignOut(): string | null;
  signOut(thisTabOnly?: boolean): Promise<void>;
  dispose(): void;
};
export class SupabaseWardAuth implements WardBrowserAuthAdapter {
  private session: Session | null = null;
  private generation = 0;
  private disposed = false;
  private requests = new Set<AbortController>();
  private refreshTask: Promise<void> | null = null;
  /** The signed-in account's email, for the step-up sign-in. Memory only, never stored. */
  private email: string | null = null;
  /** A saved sign-in this adapter wrote or read, so a later removal by anyone else is not undone. */
  private stored = false;
  private lost = false;
  constructor(
    private readonly options: {
      url: string;
      publishableKey: string;
      storage?: StoragePort;
      /**
       * SEC-2: this browser's local storage, which keeps a recovery request's PKCE verifier until
       * its emailed link comes back (in a new tab). Without it a recovery link cannot be asked for.
       */
      linkStorage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
      fetch?: typeof fetch;
      timeoutMs?: number;
      coordinatorEmail?: string;
      /**
       * Called once whenever a held or saved session ends here: sign-out, expiry, a refused token
       * or a changed account. The app clears Ward Flow's browser storage with it
       * (`ward-browser-data.ts`).
       */
      onSessionEnded?: () => void;
    },
  ) {
    if (
      options.url.replace(/\/$/, "") !== WARD_SUPABASE_ORIGIN ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(options.publishableKey)
    )
      throw new WardAuthError("unavailable", "Shared sign-in configuration is unavailable.");
  }
  get isRecovery() {
    return this.session?.recovery === true;
  }
  get userId() {
    return this.session?.user?.id ?? null;
  }
  get accountEmail() {
    return this.email;
  }
  get storageLost() {
    return this.lost;
  }
  private assert(generation: number) {
    if (this.disposed || generation !== this.generation)
      throw new WardAuthError("cancelled", "Sign-in request cancelled.");
  }
  private clear() {
    let ended = this.session !== null;
    try {
      ended ||= this.options.storage?.getItem(WARD_AUTH_STORAGE_KEY) != null;
    } catch {
      // Storage blocked: only the in-memory session can have ended.
    }
    this.session = null;
    this.email = null;
    this.stored = this.lost = false;
    let removed: boolean;
    try {
      this.options.storage?.removeItem(WARD_AUTH_STORAGE_KEY);
      removed = true;
    } catch {
      // Browser storage is optional; it must never prevent memory or provider revocation.
      removed = false;
    }
    if (ended) this.options.onSessionEnded?.();
    return removed;
  }
  private invalidate() {
    this.generation++;
    for (const controller of this.requests) controller.abort();
    this.requests.clear();
    this.refreshTask = null;
  }
  private save(session: Session) {
    this.session = session;
    try {
      // TE-09 (audit, 5 Nov 2026): a saved sign-in removed from this tab since (another tool, or a
      // sign-out) is not written back by a refresh, so the next poll still ends the session here.
      if (this.stored && this.options.storage && this.options.storage.getItem(WARD_AUTH_STORAGE_KEY) === null) return;
      const saved: SavedSession = {
        refresh_token: session.refresh_token,
        recovery: session.recovery,
        user: session.user,
      };
      this.options.storage?.setItem(WARD_AUTH_STORAGE_KEY, JSON.stringify(saved));
      this.stored = this.options.storage !== undefined;
      this.lost = false;
    } catch {
      // Keep rotated credentials in memory. Remove an older saved session when possible. SD-05: the
      // removal is this adapter's own, so `storageLost` tells the app it is not a sign-out elsewhere.
      this.stored = false;
      this.lost = true;
      try {
        this.options.storage?.removeItem(WARD_AUTH_STORAGE_KEY);
      } catch {
        // A storage failure does not invalidate the verified in-memory session.
      }
    }
  }
  private async request(
    path: string,
    init: RequestInit = {},
    token?: string,
    generation = this.generation,
  ): Promise<unknown> {
    this.assert(generation);
    const controller = new AbortController();
    this.requests.add(controller);
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 10000);
    try {
      const response = await (this.options.fetch ?? fetch)(WARD_SUPABASE_ORIGIN + "/auth/v1" + path, {
        ...init,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
        headers: {
          apikey: this.options.publishableKey,
          ...(token ? { authorization: "Bearer " + token } : {}),
          "content-type": "application/json",
        },
      });
      this.assert(generation);
      if (!response.ok) {
        // Live audit, 8 Nov 2026: many desks behind one hospital address can hit the sign-in rate
        // limit. Nothing is spent by a 429, so callers may retry; say why instead of "unavailable".
        if (response.status === 429) throw new WardAuthError("unavailable", WARD_AUTH_BUSY_MESSAGE);
        // SEC-2: an unknown or spent recovery code is a 404 from the PKCE exchange, not an outage.
        const rejected =
          [400, 401, 403, 422].includes(response.status) ||
          (response.status === 404 && path.includes("grant_type=pkce"));
        if (
          (token && [401, 403].includes(response.status)) ||
          // A reload always refreshes now (H-0044), so any refused refresh token ends the session.
          ([400, 401, 403].includes(response.status) && path.includes("grant_type=refresh_token"))
        ) {
          this.clear();
          throw new WardAuthError("session", "Your session has expired. Sign in again.");
        }
        throw new WardAuthError(
          rejected ? "credentials" : "unavailable",
          rejected
            ? "Sign-in or password request was refused. Check your details or request a new recovery link."
            : "Sign-in service is unavailable. Try again.",
        );
      }
      if (response.status === 204) return null;
      const result = await response.json();
      this.assert(generation);
      return result;
    } catch (error) {
      this.assert(generation);
      if (error instanceof WardAuthError) throw error;
      throw new WardAuthError("unavailable", "Sign-in service is unavailable. Try again.");
    } finally {
      clearTimeout(timer);
      this.requests.delete(controller);
    }
  }
  private readSession(value: unknown, recovery: boolean): Session {
    const row = value as Record<string, unknown>;
    if (
      !row ||
      typeof row.access_token !== "string" ||
      !row.access_token ||
      typeof row.refresh_token !== "string" ||
      !row.refresh_token ||
      typeof row.expires_in !== "number" ||
      !Number.isFinite(row.expires_in) ||
      row.expires_in <= 0
    )
      throw new WardAuthError("unavailable", "Sign-in returned an invalid session.");
    return {
      access_token: row.access_token,
      refresh_token: row.refresh_token,
      expiresAt: Date.now() + row.expires_in * 1000,
      recovery,
    };
  }
  private async verify(session: Session, generation = this.generation) {
    this.adopt(session, (await this.request("/user", {}, session.access_token, generation)) as User, generation);
  }
  private adopt(session: Session, user: User, generation: number) {
    if (!user || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id))
      throw new WardAuthError("unavailable", "Sign-in returned an invalid account.");
    if (session.user && session.user.id !== user.id) {
      this.clear();
      throw new WardAuthError("session", "The signed-in account changed. Sign in again.");
    }
    this.assert(generation);
    // Only the id is kept in the saved session. The email stays in memory, for the step-up.
    this.save({ ...session, user: { id: user.id } });
    const email = (user as { email?: unknown }).email;
    this.email = typeof email === "string" && email ? email : null;
  }
  /**
   * The step-up sign-in (role access plan feature 9): the same account signs in again with its
   * password, so the server sees a recent sign-in. A different account, or none, is refused and
   * the session is cleared. A wrong password is a form answer and keeps the session.
   */
  async reauthenticate(password: string) {
    const id = this.userId;
    const email = this.email;
    if (!this.session || this.isRecovery || !id || !email)
      throw new WardAuthError("session", "Sign in again to carry on.");
    const generation = this.generation;
    const value = await this.request(
      "/token?grant_type=password",
      { method: "POST", body: JSON.stringify({ email, password }) },
      undefined,
      generation,
    );
    await this.verify({ ...this.readSession(value, false), user: { id } }, generation);
  }
  async restore(recovery: WardRecoveryLink | null = null) {
    if (recovery) {
      this.invalidate();
      this.clear();
      const generation = this.generation;
      // SEC-2: the code counts only with the verifier this browser kept when it asked for the link.
      let value: unknown;
      try {
        value = await this.request(
          "/token?grant_type=pkce",
          {
            method: "POST",
            body: JSON.stringify({ auth_code: recovery.code, code_verifier: recovery.verifier }),
          },
          undefined,
          generation,
        );
      } catch (error) {
        if (error instanceof WardAuthError && error.kind === "credentials")
          throw new WardAuthError("session", WARD_RECOVERY_LINK_INVALID);
        throw error;
      }
      const session = this.readSession(value, true);
      // The code is spent now, so a retry must not ask for it again: the reply names its account.
      const named = (value as { user?: { id?: unknown; email?: unknown } } | null)?.user;
      if (typeof named?.id === "string" && typeof named.email === "string" && named.email)
        this.adopt(session, named as User, generation);
      else {
        this.save(session);
        await this.verify(session, generation);
      }
      return;
    }
    let saved: string | null | undefined;
    try {
      saved = this.options.storage?.getItem(WARD_AUTH_STORAGE_KEY);
    } catch {
      // No readable saved credentials: start signed out, as with memory-only auth.
      return;
    }
    if (!saved) return;
    try {
      const parsed = readSavedSession(JSON.parse(saved));
      if (!parsed) throw new Error();
      this.session = parsed;
      this.stored = true;
    } catch {
      this.clear();
      throw new WardAuthError("session", "Your session has expired. Sign in again.");
    }
    // A saved session has no access token, so this always refreshes, and the refresh checks the
    // account. A second account check here would only add a call to every reload.
    await this.refreshIfNeeded();
  }
  async signUp(email: string, password: string, redirectTo?: string) {
    const nominated = this.options.coordinatorEmail?.trim().toLowerCase();
    const normalized = email.trim().toLowerCase();
    if (!nominated || normalized !== nominated)
      throw new WardAuthError("credentials", "Account creation is restricted to the nominated coordinator email.");
    this.invalidate();
    this.clear();
    const redirect = redirectTo ? new URL(redirectTo) : null;
    if (redirect && (redirect.pathname !== "/bedchart" || redirect.search || redirect.hash))
      throw new WardAuthError("unavailable", "Invalid confirmation destination.");
    const result = (await this.request(
      "/signup" + (redirect ? "?redirect_to=" + encodeURIComponent(redirect.toString()) : ""),
      { method: "POST", body: JSON.stringify({ email: normalized, password }) },
    )) as Record<string, unknown>;
    // Never adopt a signup session: confirmation and a separate sign-in are required.
    if (result?.access_token || result?.refresh_token)
      throw new WardAuthError(
        "credentials",
        "Email confirmation must be enabled before coordinator setup can continue.",
      );
  }
  async signIn(email: string, password: string) {
    this.invalidate();
    this.clear();
    const generation = this.generation;
    const value = await this.request(
      "/token?grant_type=password",
      { method: "POST", body: JSON.stringify({ email, password }) },
      undefined,
      generation,
    );
    await this.verify(this.readSession(value, false), generation);
  }
  private async refreshIfNeeded(force = false) {
    if (!this.session || (!force && this.session.expiresAt > Date.now() + 60000)) return;
    if (this.refreshTask) return this.refreshTask;
    const session = this.session;
    const generation = this.generation;
    const task = (async () => {
      const value = await this.request(
        "/token?grant_type=refresh_token",
        { method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token }) },
        undefined,
        generation,
      );
      const next = { ...this.readSession(value, session.recovery), user: session.user };
      // Supabase may rotate the refresh token on success; keep it so a transient
      // verification failure can retry without reusing the consumed token.
      this.assert(generation);
      this.save(next);
      // #839: the refresh reply names its account, so a reload need not wait on /user as well. The
      // same account check runs on it. A reply without the id or email still asks /user.
      const named = (value as { user?: { id?: unknown; email?: unknown } } | null)?.user;
      if (session.user && typeof named?.id === "string" && typeof named.email === "string" && named.email)
        this.adopt(next, named as User, generation);
      else await this.verify(next, generation);
    })();
    this.refreshTask = task;
    try {
      await task;
    } finally {
      if (this.refreshTask === task) this.refreshTask = null;
    }
  }
  /** `refresh` forces one refresh, for the single retry after a Ward Flow server 401 (audit 24-3 SM-2). */
  async token(options: { refresh?: boolean } = {}) {
    this.assert(this.generation);
    if (!this.session || this.isRecovery)
      throw new WardAuthError("session", "Complete sign-in or password recovery first.");
    await this.refreshIfNeeded(options.refresh);
    if (!this.session) throw new WardAuthError("session", "Sign in again.");
    return this.session.access_token;
  }
  async recover(email: string, redirectTo: string) {
    const redirect = new URL(redirectTo);
    if (redirect.pathname !== "/bedchart" || redirect.search || redirect.hash)
      throw new WardAuthError("unavailable", "Invalid recovery destination.");
    // SEC-2 (Josh, 6 Nov 2026): a PKCE recovery. The link Supabase emails carries a code that only
    // works with this verifier, kept in this browser alone, so the link signs in nowhere else.
    const storage = this.options.linkStorage;
    // Offline, no email can go, so ask for nothing and keep the last link working.
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      throw new WardAuthError("unavailable", "Sign-in service is unavailable. Try again.");
    const verifier = createPkceVerifier();
    const challenge = await pkceChallenge(verifier);
    let previous: string | null = null;
    try {
      if (!storage) throw new Error();
      previous = storage.getItem(WARD_RECOVERY_VERIFIER_KEY);
      const saved = JSON.stringify({ verifier, createdAt: Date.now() });
      storage.setItem(WARD_RECOVERY_VERIFIER_KEY, saved);
      // The device storage wrapper never throws (a blocked or full store drops the write quietly),
      // so read the verifier back: no email goes out for a link that could never be opened here.
      if (storage.getItem(WARD_RECOVERY_VERIFIER_KEY) !== saved) throw new Error();
    } catch {
      throw new WardAuthError(
        "unavailable",
        "This browser could not keep the recovery request. Allow this site to store data, then try again.",
      );
    }
    try {
      await this.request("/recover?redirect_to=" + encodeURIComponent(redirect.toString()), {
        method: "POST",
        body: JSON.stringify({ email, code_challenge: challenge, code_challenge_method: "s256" }),
      });
    } catch (error) {
      // A refused request sent no email, so the earlier link's verifier comes back. Any other
      // failure may still have sent the email, so the new verifier stays until it lapses.
      if (error instanceof WardAuthError && error.kind === "credentials") {
        try {
          if (previous === null) storage.removeItem(WARD_RECOVERY_VERIFIER_KEY);
          else storage.setItem(WARD_RECOVERY_VERIFIER_KEY, previous);
        } catch {
          // Storage went away mid-request; the earlier link then needs a new request.
        }
      }
      throw error;
    }
  }
  async updatePassword(password: string) {
    if (!this.isRecovery || !this.session) throw new WardAuthError("session", "Open a password recovery link first.");
    await this.refreshIfNeeded();
    if (!this.session) throw new WardAuthError("session", "Your session has expired. Sign in again.");
    // A recovery session saved before its account check finished (the check failed or the page
    // closed) names no account yet. Finish that check first, so no password changes on an account
    // this browser has not confirmed. The recovery code is spent, so it is never exchanged again.
    if (!this.session.user?.id) await this.verify(this.session);
    const session = this.session;
    if (!session?.user?.id) throw new WardAuthError("session", "Your session has expired. Sign in again.");
    const generation = this.generation;
    const user = (await this.request(
      "/user",
      { method: "PUT", body: JSON.stringify({ password }) },
      session.access_token,
      generation,
    )) as User;
    if (user?.id !== session.user?.id) {
      this.clear();
      throw new WardAuthError("session", "The signed-in account changed. Sign in again.");
    }
    this.save({ ...session, recovery: false });
  }
  /**
   * Part B item 49 groundwork (26 October 2026): signing in with a second step. Nothing in the app
   * calls these yet. They wait for the health service's sign-in or for Supabase factors to be set up.
   *
   * The second-step factors on this account: an authenticator app code (TOTP).
   */
  async secondStepFactors(): Promise<{ id: string; verified: boolean }[]> {
    const token = await this.token();
    const user = (await this.request("/user", {}, token)) as { factors?: unknown } | null;
    if (!Array.isArray(user?.factors)) return [];
    return user.factors.flatMap((factor: Record<string, unknown>) =>
      factor && typeof factor.id === "string" && factor.factor_type === "totp"
        ? [{ id: factor.id, verified: factor.status === "verified" }]
        : [],
    );
  }
  /** Start adding an authenticator app. The QR code and link are shown once and never stored. */
  async enrolSecondStep(name: string): Promise<{ id: string; qrCode: string; uri: string }> {
    const token = await this.token();
    const result = (await this.request(
      "/factors",
      { method: "POST", body: JSON.stringify({ factor_type: "totp", friendly_name: name }) },
      token,
    )) as { id?: unknown; totp?: { qr_code?: unknown; uri?: unknown } } | null;
    const { id } = result ?? {};
    const qrCode = result?.totp?.qr_code;
    const uri = result?.totp?.uri;
    if (
      typeof id !== "string" ||
      typeof qrCode !== "string" ||
      typeof uri !== "string" ||
      !uri.startsWith("otpauth://")
    )
      throw new WardAuthError("unavailable", "The second step could not be set up. Try again.");
    return { id, qrCode, uri };
  }
  /** Check a 6-digit code from the authenticator app. The raised sign-in replaces the current one. */
  async verifySecondStep(factorId: string, code: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/i.test(factorId) || !/^\d{6}$/.test(code))
      throw new WardAuthError("credentials", "Enter the 6-digit code from your authenticator app.");
    const id = this.userId;
    const token = await this.token();
    const generation = this.generation;
    const path = "/factors/" + factorId;
    const challenge = (await this.request(path + "/challenge", { method: "POST" }, token, generation)) as {
      id?: unknown;
    } | null;
    if (typeof challenge?.id !== "string")
      throw new WardAuthError("unavailable", "Sign-in service is unavailable. Try again.");
    const value = await this.request(
      path + "/verify",
      { method: "POST", body: JSON.stringify({ challenge_id: challenge.id, code }) },
      token,
      generation,
    );
    await this.verify({ ...this.readSession(value, false), user: id ? { id } : undefined }, generation);
  }
  /**
   * Where to send this browser to sign in with the health service's own sign-in (single sign-on).
   * Its identity provider applies the service's multi-factor rule.
   */
  async singleSignOnUrl(domain: string, redirectTo: string): Promise<string> {
    const redirect = new URL(redirectTo);
    if (redirect.pathname !== "/bedchart" || redirect.search || redirect.hash)
      throw new WardAuthError("unavailable", "Invalid sign-in destination.");
    const result = (await this.request("/sso", {
      method: "POST",
      body: JSON.stringify({
        domain: domain.trim().toLowerCase(),
        redirect_to: redirect.toString(),
        skip_http_redirect: true,
      }),
    })) as { url?: unknown } | null;
    try {
      const url = new URL(String(result?.url));
      if (url.protocol === "https:") return url.toString();
    } catch {
      // Not a usable address: refused below.
    }
    throw new WardAuthError("unavailable", "The health service sign-in is not available. Try again.");
  }
  /** Capture a verified token only for bounded phone-alert cleanup during sign-out. */
  captureAccessTokenForSignOut() {
    return !this.disposed && this.session?.user && !this.isRecovery && this.session.expiresAt > Date.now()
      ? this.session.access_token
      : null;
  }
  async signOut(thisTabOnly = false) {
    const token = this.session?.access_token;
    this.invalidate();
    // Audit 24-3 SM-1: another tab on this sign-in is in use, so the server session stays for it.
    // This tab's own saved copy still goes (session storage is per tab), so a reload here cannot
    // restore the workspace without a password. No server sign-out and no session-ended sweep:
    // both would reach the other tab. The caller clears this tab's other Ward Flow data.
    if (thisTabOnly) {
      this.session = null;
      this.email = null;
      this.stored = this.lost = false;
      try {
        this.options.storage?.removeItem(WARD_AUTH_STORAGE_KEY);
      } catch {
        throw new WardAuthError(
          "unavailable",
          "Signed out here, but this browser could not remove saved sign-in details. Clear this site's browser data before sharing the device.",
        );
      }
      return;
    }
    const removed = this.clear();
    let logoutFailure: unknown;
    try {
      if (token) await this.request("/logout?scope=local", { method: "POST" }, token);
    } catch (error) {
      logoutFailure = error;
    }
    if (!removed)
      throw new WardAuthError(
        "unavailable",
        "Signed out here, but this browser could not remove saved sign-in details. Clear this site's browser data before sharing the device.",
      );
    if (logoutFailure) throw logoutFailure;
  }
  dispose() {
    this.disposed = true;
    this.invalidate();
    this.session = null;
  }
}
