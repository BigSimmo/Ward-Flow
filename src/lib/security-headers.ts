// Central definition of the security response headers applied to every route
// (wired into next.config.ts `headers()`). Kept in its own module so the header
// contract can be unit-tested — see tests/security-headers.test.ts.
//
// IMPORTANT — do NOT add `Cross-Origin-Embedder-Policy: require-corp` here.
// Under require-corp the browser blocks every cross-origin subresource that
// lacks a CORP/CORS opt-in. The former clinical app hit exactly that with
// Supabase Storage signed-URL images ("Image preview failed"). Nothing in the
// browser app relies on cross-origin isolation (no SharedArrayBuffer /
// crossOriginIsolated usage), so COEP is omitted rather than reintroducing that
// failure mode.

export type SecurityHeader = { key: string; value: string };

export type SecurityHeaderFlags = {
  // Next.js dev server: allows `unsafe-eval` in the script-src for React refresh.
  isDevelopment: boolean;
  // Local http runtime (dev or Playwright against http://localhost): skip
  // HTTPS-only hardening (upgrade-insecure-requests, HSTS) that would break http.
  isLocalHttpRuntime: boolean;
};

// Single source of truth for the runtime flags that shape the policy. Both the
// static headers (next.config.ts) and the per-request nonce CSP (src/proxy.ts)
// derive from this, so the HSTS/upgrade-insecure-requests gating stays in lockstep
// with the script-src gating instead of drifting between two hand-copied copies.
export function resolveRuntimeFlags(): SecurityHeaderFlags {
  const isDevelopment = process.env.NODE_ENV === "development";
  return {
    isDevelopment,
    isLocalHttpRuntime: isDevelopment || process.env.PLAYWRIGHT_BASE_URL?.startsWith("http://localhost:") === true,
  };
}

export type ContentSecurityPolicyOptions = SecurityHeaderFlags & {
  // Per-request nonce (base64) generated in src/proxy.ts. script-src allow-lists
  // this nonce instead of 'unsafe-inline', so only scripts carrying it execute.
  nonce: string;
  // Exact connect-src origins for the selected shared workspace and identity provider.
  sharedOrigins?: readonly string[];
};

/**
 * The browser sign-in provider: Supabase is the current and only shipped provider (decision D-55),
 * and blank selects it. Mirrors `selectWardAuthProvider` in ward-shared-access.tsx.
 * See docs/ward-flow/DATABASE.md before adding a provider.
 */
export function resolveWardAuthProvider(): string {
  return process.env.NEXT_PUBLIC_WARD_AUTH_PROVIDER?.trim() || "supabase";
}

// Browser auth and the workspace API are scoped to configured exact origins.
// HTTP is permitted only for an explicitly configured loopback API in development.
// NEXT_PUBLIC_* is fixed at build time; no provider wildcard is allowed.
export function resolveSharedWorkspaceOrigins(
  baseUrl: string | undefined = process.env.NEXT_PUBLIC_WARD_API_BASE_URL,
): string[] {
  if (!baseUrl) return [];
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return [];
  }
  if (url.username || url.password) return [];
  const provider = resolveWardAuthProvider();
  const loopback =
    process.env.NODE_ENV === "development" &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !loopback) return [];
  if (provider === "supabase") {
    // S12 (30 Nov 2026 audit): the one approved project address is written here on purpose, so a
    // changed environment variable can never widen the policy. Moving to another Supabase project
    // means changing it here, in backend/ward-flow/supabase-config.mjs, in front-door-admission.ts,
    // ward-auth-link.ts, ward-supabase-auth.ts and ward-shared-build-settings.ts together; until
    // then sign-in fails closed (no workspace origins), not open.
    if (process.env.NEXT_PUBLIC_WARD_SUPABASE_URL?.replace(/\/$/, "") !== "https://zakzoemeedfepxcstsou.supabase.co")
      return [];
    return [url.origin, "https://zakzoemeedfepxcstsou.supabase.co"];
  }
  return [];
}

export function buildContentSecurityPolicy({
  isDevelopment,
  isLocalHttpRuntime,
  nonce,
  sharedOrigins = [],
}: ContentSecurityPolicyOptions): string {
  // Production: nonce + 'strict-dynamic' is the modern strict-CSP shape. CSP3
  // browsers ignore host allow-lists AND 'unsafe-inline' for scripts, running
  // only the nonce'd bootstrap (and scripts it loads). Next.js reads the nonce
  // from the request CSP header and stamps its own framework/bundle/flight
  // scripts automatically; the one hand-authored inline script (theme-flash guard
  // in app/layout.tsx) carries the nonce explicitly via the `x-nonce` header.
  //
  // Development: keep 'unsafe-inline' + 'unsafe-eval' and NO 'strict-dynamic'.
  // The Turbopack dev server injects HMR/runtime and route-chunk <script src>
  // tags that are not nonce-tagged; 'strict-dynamic' would disable the 'self'
  // allow-list and block every one of them (blank page + broken interactions).
  // Dev is not the shipped security boundary, so it retains the pre-migration
  // policy. style-src keeps 'unsafe-inline' in both (Next's font + inline styles
  // are not nonce-tagged); only production script-src is nonce-gated.
  const scriptSrc = isDevelopment
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; `;
  const upgradeInsecureRequests = isLocalHttpRuntime ? "" : "upgrade-insecure-requests; ";

  return (
    "default-src 'self'; " +
    "base-uri 'self'; " +
    "object-src 'none'; " +
    "frame-ancestors 'none'; " +
    "form-action 'self'; " +
    upgradeInsecureRequests +
    // img-src/media-src/connect-src are same-origin only. The former clinical app's
    // Supabase Storage allowance (*.supabase.co) was removed on 4 October 2026:
    // Ward Flow loads no cross-origin media. Auth calls get only the exact
    // configured project origin through connect-src, never media allowances.
    "img-src 'self' data: blob:; " +
    "media-src 'self'; " +
    // No external error-ingest origin: Ward Flow has no browser monitoring
    // SDK. Optional Sentry reporting is server-side only (sentry-server.ts),
    // so the browser never contacts Sentry. Add an external origin only with
    // an explicitly configured integration and its privacy review. The one
    // exception is the shared Supabase workspace (resolveSharedWorkspaceOrigins).
    `connect-src ${["'self'", ...sharedOrigins].join(" ")}; ` +
    "worker-src 'self'; " +
    "manifest-src 'self'; " +
    scriptSrc +
    "style-src 'self' 'unsafe-inline'"
  );
}

// Static security headers applied to every route via next.config.ts. NOTE:
// Content-Security-Policy is intentionally NOT here — it carries a per-request
// nonce and is emitted from src/proxy.ts (see buildContentSecurityPolicy).
export function buildSecurityHeaders(flags: SecurityHeaderFlags): SecurityHeader[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-site" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // No Cross-Origin-Embedder-Policy — see module header note.
    // Ward Flow has no camera, microphone, geolocation or payment workflow.
    // Re-grant a capability only with its deliberately implemented entry point.
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    { key: "Origin-Agent-Cluster", value: "?1" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    ...(flags.isLocalHttpRuntime
      ? []
      : [
          // S12: `preload` only marks this site as eligible. Do not submit the domain to the browser
          // preload list unless that is intended: removal from the list takes months.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ]),
  ];
}
