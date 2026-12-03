import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  canonicalHostTarget,
  hasMalformedWardFlowEncoding,
  movedRouteTarget,
  proxy,
  shouldBlockProductionMockups,
} from "../src/proxy";
import { DEVELOPER_GATED_PATH_PREFIXES } from "@/lib/developer-area/headers";

// The proxy owns the per-request nonce CSP (see src/proxy.ts). CI's verify:ui
// only exercises the *dev* CSP path (Turbopack keeps 'unsafe-inline'); these
// unit tests run under NODE_ENV=test, so buildContentSecurityPolicy takes its
// production branch — this is the only automated coverage of the strict,
// shipped nonce policy.

function requestFor(path = "/"): NextRequest {
  return new NextRequest(new URL(`http://localhost${path}`));
}

function scriptSrcOf(csp: string): string {
  const directive = csp.split(";").find((d) => d.trim().startsWith("script-src"));
  if (!directive) throw new Error(`no script-src in CSP: ${csp}`);
  return directive.trim();
}

describe("proxy content-security-policy", () => {
  it("emits a per-request nonce with strict-dynamic and no unsafe-inline (production shape)", async () => {
    const res = await proxy(requestFor("/"));
    const csp = res.headers.get("content-security-policy");
    expect(csp).toBeTruthy();

    const scriptSrc = scriptSrcOf(csp!);
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=_-]+'/);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it("preserves the other CSP directives unchanged", async () => {
    const csp = (await proxy(requestFor("/"))).headers.get("content-security-policy")!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data: blob:;");
    expect(csp).toContain("media-src 'self';");
    // No browser Sentry SDK exists, so connect-src carries no third-party telemetry
    // origin (2026-09-02 audit, L34).
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toContain("sentry.io");
    // The former clinical app's Supabase Storage origin was removed (4 October 2026).
    expect(csp).not.toContain("supabase.co");
    // OpenAI calls are server-side only; the browser must not be allowed to
    // reach the provider origin (2026-07-13 audit, finding 12).
    expect(csp).not.toContain("api.openai.com");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("generates a fresh, unguessable nonce on every request", async () => {
    const nonces = new Set<string>();
    for (let i = 0; i < 5; i += 1) {
      const csp = (await proxy(requestFor("/"))).headers.get("content-security-policy")!;
      const nonce = csp.match(/'nonce-([^']+)'/)![1];
      expect(nonce.length).toBeGreaterThanOrEqual(16);
      nonces.add(nonce);
    }
    expect(nonces.size).toBe(5);
  });

  it("threads the same nonce into the SSR request headers (x-nonce)", async () => {
    const res = await proxy(requestFor("/"));
    const cspNonce = res.headers.get("content-security-policy")!.match(/'nonce-([^']+)'/)![1];

    // NextResponse.next({ request: { headers } }) forwards overridden request
    // headers back through the response via x-middleware-request-* so the SSR
    // render sees x-nonce. Assert the forwarded nonce matches the enforced CSP.
    const overridden = res.headers.get("x-middleware-override-headers") ?? "";
    expect(overridden).toContain("x-nonce");
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(cspNonce);
  });
});

describe("production mockup boundary", () => {
  it("blocks ordinary production traffic and permits only the explicit isolated Playwright advisory profile", () => {
    expect(shouldBlockProductionMockups("/mockups/tools-workflow-board", { NODE_ENV: "production" })).toBe(true);
    expect(
      shouldBlockProductionMockups("/mockups/tools-workflow-board", {
        NODE_ENV: "production",
        PLAYWRIGHT_OFFLINE_MODE: "true",
      }),
    ).toBe(true);
    expect(
      shouldBlockProductionMockups("/mockups/tools-workflow-board", {
        NODE_ENV: "production",
        NEXT_PUBLIC_MOCKUPS_ENABLED: "true",
      }),
    ).toBe(true);
    expect(
      shouldBlockProductionMockups("/mockups/tools-workflow-board", {
        NODE_ENV: "production",
        PLAYWRIGHT_OFFLINE_MODE: "true",
        NEXT_PUBLIC_MOCKUPS_ENABLED: "true",
      }),
    ).toBe(false);
    expect(shouldBlockProductionMockups("/applications", { NODE_ENV: "production" })).toBe(false);
  });

  // #L69: ward-flow is one of the entries in DEVELOPER_GATED_PATH_PREFIXES but had
  // no coverage here at all — a dropped prefix would fail closed (404), but
  // nothing would catch it.
  it("lets the Ward Flow subtree through the blanket block, and keeps a look-alike prefix blocked", () => {
    for (const path of ["/bedchart", "/bedchart/constellation"]) {
      expect(shouldBlockProductionMockups(path, { NODE_ENV: "production" }), path).toBe(false);
    }
    expect(shouldBlockProductionMockups("/mockups/ward-flow-archive", { NODE_ENV: "production" })).toBe(true);
  });
});

describe("developer-area header (x-developer-area)", () => {
  it("sets the header for no path now that nothing under /mockups is public, and strips a client-supplied copy", async () => {
    const wardFlowSignInResponse = await proxy(requestFor("/bedchart-sign-in"));
    expect(wardFlowSignInResponse.headers.get("x-middleware-request-x-developer-area")).toBeNull();

    const otherRequest = requestFor("/documents/some-id");
    otherRequest.headers.set("x-developer-area", "1");
    otherRequest.headers.set("x-developer-area-path", "/bedchart-sign-in");
    const otherResponse = await proxy(otherRequest);
    // Spoofed header must not survive into the forwarded request.
    expect(otherResponse.headers.get("x-middleware-request-x-developer-area")).toBeNull();
    expect(otherResponse.headers.get("x-middleware-request-x-developer-area-path")).toBeNull();
  });

  it("forwards Ward Flow's old /mockups addresses permanently, query intact, and leaves the digest alone", async () => {
    expect(movedRouteTarget("/mockups/ward-flow")).toBe("/bedchart");
    expect(movedRouteTarget("/mockups/ward-flow/ward/rph-adult-secure")).toBe("/bedchart/ward/rph-adult-secure");
    expect(movedRouteTarget("/mockups/ward-flow-sign-in")).toBe("/bedchart-sign-in");
    // One hop for the retired constellation and Network screens, not two.
    expect(movedRouteTarget("/mockups/ward-flow/constellation")).toBe("/bedchart");
    expect(movedRouteTarget("/mockups/ward-flow/network")).toBe("/bedchart");
    expect(movedRouteTarget("/mockups/ward-flow-digest")).toBeNull();
    expect(movedRouteTarget("/mockups/ward-flow-archive")).toBeNull();
    expect(movedRouteTarget("/bedchart/capacity")).toBeNull();

    const response = await proxy(requestFor("/mockups/ward-flow/referrals?view=open"));
    expect(response.status).toBe(308);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/bedchart/referrals");
    expect(new URL(response.headers.get("location") ?? "").search).toBe("?view=open");
    expect(response.headers.get("content-security-policy")).toBeTruthy();
  });

  it("forwards no Ward Flow offline marker, which nothing reads (CQ-14)", async () => {
    const wardResponse = await proxy(requestFor("/bedchart/capacity"));
    expect(wardResponse.headers.get("x-middleware-request-x-ward-flow-offline")).toBeNull();
  });

  // #L69: the case above only exercises one gated prefix directly, so a
  // regression that dropped another prefix from DEVELOPER_GATED_PATH_PREFIXES
  // would fail closed (a bare 404 via the blanket production block) rather than
  // open — safe, but silent, and a reviewer would not know to look for the
  // others. Iterates the constant itself so this cannot silently narrow again.
  it("sets the header for every prefix in DEVELOPER_GATED_PATH_PREFIXES, not only the one the case above names", async () => {
    for (const prefix of DEVELOPER_GATED_PATH_PREFIXES) {
      const deepPath = `${prefix}/deep/path`;
      const response = await proxy(requestFor(deepPath));
      expect(response.headers.get("x-middleware-request-x-developer-area"), deepPath).toBe("1");
      expect(response.headers.get("x-middleware-request-x-developer-area-path"), deepPath).toBe(deepPath);
    }
  });
});

describe("BedChart's new addresses (D-250)", () => {
  it("forwards every old /ward-flow address to /bedchart, in one hop, query intact", async () => {
    expect(movedRouteTarget("/ward-flow")).toBe("/bedchart");
    expect(movedRouteTarget("/ward-flow/ward/rph-adult-secure")).toBe("/bedchart/ward/rph-adult-secure");
    expect(movedRouteTarget("/ward-flow-sign-in")).toBe("/bedchart-sign-in");
    expect(movedRouteTarget("/ward-flow/network")).toBe("/bedchart");
    expect(movedRouteTarget("/ward-flow-offline.html")).toBeNull();

    const response = await proxy(requestFor("/ward-flow/referrals?view=open"));
    expect(response.status).toBe(308);
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/bedchart/referrals");
    expect(location.search).toBe("?view=open");
  });

  it("sends www.bedchart.com and the old Railway address to https://bedchart.com, and leaves others alone", () => {
    expect(canonicalHostTarget("www.bedchart.com", "/bedchart/ed", "?x=1")).toBe(
      "https://bedchart.com/bedchart/ed?x=1",
    );
    expect(canonicalHostTarget("ward-flow-shared-production.up.railway.app", "/", "")).toBe("https://bedchart.com/");
    expect(canonicalHostTarget("bedchart.com", "/bedchart", "")).toBeNull();
    expect(canonicalHostTarget("ward-flow-production.up.railway.app", "/bedchart", "")).toBeNull();
    expect(canonicalHostTarget("localhost:3000", "/bedchart", "")).toBeNull();
    expect(canonicalHostTarget(null, "/bedchart", "")).toBeNull();
  });

  it("attaches the enforced CSP header to 308 canonical host redirects ([L4b])", async () => {
    const response = await proxy(
      new NextRequest(new URL("https://www.bedchart.com/bedchart/ed?site=rph"), {
        headers: { host: "www.bedchart.com" },
      }),
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://bedchart.com/bedchart/ed?site=rph");
    expect(response.headers.get("content-security-policy")).toBeTruthy();
  });
});

describe("static compatibility redirects", () => {
  it("forwards retired constellation and Network deep-links to Home", async () => {
    for (const path of ["/bedchart/constellation", "/bedchart/network"]) {
      const response = await proxy(requestFor(path));
      expect(response.status, path).toBe(307);
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname, path).toBe("/bedchart");
    }
  });

  it("forwards /bedchart/community and /bedchart/review in proxy before layout/loading ([L3])", async () => {
    const community = await proxy(requestFor("/bedchart/community?site=rph"));
    expect(community.status).toBe(307);
    const communityLocation = new URL(community.headers.get("location")!);
    expect(communityLocation.pathname).toBe("/bedchart/hub");
    expect(communityLocation.searchParams.get("tab")).toBe("teams");
    expect(communityLocation.searchParams.get("site")).toBe("rph");
    expect(community.headers.get("content-security-policy")).toBeTruthy();

    // Dynamic team route stays untouched.
    const team = await proxy(requestFor("/bedchart/community/midland"));
    expect(team.status).toBe(200);

    const review = await proxy(requestFor("/bedchart/review?site=rph"));
    expect(review.status).toBe(307);
    const reviewLocation = new URL(review.headers.get("location")!);
    expect(reviewLocation.pathname).toBe("/bedchart/governance");
    expect(reviewLocation.searchParams.get("tab")).toBe("review");
    expect(reviewLocation.searchParams.get("site")).toBe("rph");
    expect(review.headers.get("content-security-policy")).toBeTruthy();

    // The target's own tab wins over a request's tab; unrelated parameters such as site stay.
    const overridden = await proxy(requestFor("/bedchart/review?tab=registers&site=rph"));
    const overriddenLocation = new URL(overridden.headers.get("location")!);
    expect(overriddenLocation.searchParams.get("tab")).toBe("review");
    expect(overriddenLocation.searchParams.get("site")).toBe("rph");

    const movedReview = await proxy(requestFor("/ward-flow/review"));
    expect(movedReview.status).toBe(308);
    const movedLocation = new URL(movedReview.headers.get("location")!);
    expect(movedLocation.pathname).toBe("/bedchart/governance");
    expect(movedLocation.searchParams.get("tab")).toBe("review");
  });

  it("forwards the other alias addresses before the app loads (A33), keeping the query", async () => {
    const aliases: [string, string][] = [
      ["/bedchart/command", "/bedchart"],
      ["/bedchart/queue", "/bedchart/waiting"],
      ["/bedchart/escalation", "/bedchart/waiting"],
      ["/bedchart/exceptions", "/bedchart/waiting"],
      ["/bedchart/delays", "/bedchart/waiting"],
      ["/bedchart/statistics/overview", "/bedchart/statistics"],
    ];
    for (const [path, target] of aliases) {
      const response = await proxy(requestFor(`${path}?site=rph`));
      expect(response.status, path).toBe(307);
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname, path).toBe(target);
      expect(location.search, path).toBe("?site=rph");
    }
  });
});

describe("cross-site mutation blocking", () => {
  it("blocks cross-site POST requests to API routes with 403", async () => {
    const request = new NextRequest(new URL("http://localhost/api/documents"), {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    const response = await proxy(request);
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.code).toBe("cross_site_forbidden");
  });

  it("allows same-origin API mutations", async () => {
    const request = new NextRequest(new URL("http://localhost/api/documents"), {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin" },
    });
    const response = await proxy(request);
    expect(response.status).not.toBe(403);
  });
});

describe("API CSRF guard beyond Sec-Fetch-Site: cross-site (L28)", () => {
  function mutation(headers: Record<string, string>) {
    return new NextRequest(new URL("http://localhost/api/documents"), { method: "POST", headers });
  }

  it("blocks a same-site request whose Origin is a sibling subdomain", async () => {
    const response = await proxy(mutation({ "sec-fetch-site": "same-site", origin: "http://evil.localhost" }));
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("cross_site_forbidden");
  });

  it("blocks a request without Fetch Metadata whose Origin does not match the request host", async () => {
    const response = await proxy(mutation({ origin: "https://attacker.example" }));
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("cross_site_forbidden");
  });

  it("blocks a request without Fetch Metadata or Origin whose Referer is another host", async () => {
    const response = await proxy(mutation({ referer: "https://attacker.example/form" }));
    expect(response.status).toBe(403);
  });

  it("allows a request without Fetch Metadata whose Origin matches the request host", async () => {
    const response = await proxy(mutation({ origin: "http://localhost" }));
    expect(response.status).not.toBe(403);
  });

  // A4-12 (12 October 2026 review): a mutation with no Fetch Metadata, Origin or Referer is
  // refused. Ward Flow has no non-browser API client, so the former pass was only an open door.
  it("refuses a mutation that sends neither Fetch Metadata, Origin nor Referer", async () => {
    const response = await proxy(mutation({}));
    expect(response.status).toBe(403);
  });

  // A4-15: the blanket /api/webhooks/** exemption is gone; it would fail open for any future route.
  it("applies the Origin check to webhook-shaped routes too", async () => {
    const request = new NextRequest(new URL("http://localhost/api/webhooks/supabase"), {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    });
    const response = await proxy(request);
    expect(response.status).toBe(403);
  });
});

// The developer-gated area grew from two prefixes to four, and three comments went on
// describing "the two prototypes" / "the two developer-gated subtrees" — under-describing
// the authorization surface on the files that implement it (2026-09-02 audit, L76/L82).
// The durable fix is that a comment names the constant instead of counting, so this guard
// checks the naming rather than any particular wording.
describe("developer-gated area comments name the constant instead of counting (L76/L82)", () => {
  const commented = ["src/proxy.ts"] as const;

  it("points every gated-area comment at DEVELOPER_GATED_PATH_PREFIXES", () => {
    for (const relativePath of commented) {
      const source = readFileSync(resolve(process.cwd(), relativePath), "utf8");
      expect(source).toContain("DEVELOPER_GATED_PATH_PREFIXES");
      // Any wording that fixes the number is what went stale before.
      expect(source).not.toMatch(/\btwo (?:prototypes|developer-gated|subtrees)/i);
      expect(source).not.toMatch(/\bthe two (?:subtrees|prefixes)\b/i);
    }
  });
});

// F3 (frontend audit, 5 Nov 2026; A1K-05, H-0195): Next fails decoding a bad percent-encoding in a
// dynamic segment before the page runs, so the proxy answers a real 404 first.
describe("proxy malformed Ward Flow addresses", () => {
  it("rewrites a bad percent-encoding to the not-found page with a 404 status", async () => {
    for (const path of ["/bedchart/people/%E0%A4", "/bedchart/movements/WF-%E0%A4%A", "/bedchart/board/%ZZ"]) {
      const res = await proxy(requestFor(path));
      expect(res.status).toBe(404);
      expect(res.headers.get("x-middleware-rewrite")).toContain("/ward-flow-malformed-address");
      expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    }
  });

  it("also answers a bad percent-encoding outside Ward Flow with a 404", async () => {
    for (const path of ["/%E0%A4%A", "/sign-in%E0%A4%A", "/other/%ZZ"]) {
      const res = await proxy(requestFor(path));
      expect(res.status).toBe(404);
      expect(res.headers.get("x-middleware-rewrite")).toContain("/ward-flow-malformed-address");
    }
    expect(hasMalformedWardFlowEncoding("/bedchart/%E0%A4%A")).toBe(true);
  });

  it("lets a well-formed address through, even an unknown id", async () => {
    for (const path of ["/bedchart/people/nope", "/bedchart/people/PT-004", "/bedchart/movements/WF-%41"]) {
      const res = await proxy(requestFor(path));
      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    }
    expect(hasMalformedWardFlowEncoding("/api/%E0%A4")).toBe(false);
    expect(hasMalformedWardFlowEncoding("/other/%41")).toBe(false);
  });
});
