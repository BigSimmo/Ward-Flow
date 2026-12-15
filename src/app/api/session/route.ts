import { z } from "zod";
import type { NextRequest } from "next/server";

import {
  ACCOUNT_PASS_HOURS,
  DEMO_PASS_HOURS,
  FRONT_DOOR_END_COOKIE,
  FRONT_DOOR_MARKER_COOKIE,
  FRONT_DOOR_PASS_COOKIE,
  demoCodeMatches,
  frontDoorRequired,
  frontDoorSecret,
  issuePass,
  signInStartedAt,
} from "@/lib/front-door-pass";
import { edgeAddress, reserveDemoTry, trustedProxyAddressesFromEnv } from "@/lib/demo-code-tries";
import { checkFrontDoorAccount } from "@/lib/front-door-admission";
import { readFrontDoorBody } from "@/lib/front-door-body";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The front door's pass (see `@/lib/front-door-pass`). POST checks a Supabase sign-in, or a demo
 * code on the public demo, and sets the pass. DELETE ends it at sign-out, an idle sign-out and the
 * sign-in limit. Both answer 204 and do nothing while the `WARD_FRONT_DOOR` switch is off.
 *
 * The proxy's CSRF guard already refuses a cross-site POST or DELETE here.
 */

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const answer = (status: number, error?: string) =>
  error ? Response.json({ error }, { status, headers: NO_STORE }) : new Response(null, { status, headers: NO_STORE });

const tooManyTries = () => answer(429, "Too many tries. Wait 10 minutes, then try again.");

/** When the sign-in's 12-hour limit ends, from the token's first sign-in time, as the backend counts it. */
function signInEndsAt(token: string): number | null {
  const startedAt = signInStartedAt(token);
  return startedAt === null ? null : startedAt + ACCOUNT_PASS_HOURS * 3_600_000;
}

/** Secure on any https request, and always in production, where Railway's edge ends https before the app. */
function secureCookie(request: NextRequest): boolean {
  return process.env.NODE_ENV === "production" || request.nextUrl.protocol === "https:";
}

function withPass(request: NextRequest, value: string, maxAge: number, kind: "account" | "demo") {
  const secure = secureCookie(request);
  const response = new Response(null, { status: 204, headers: NO_STORE });
  const cookie = (name: string, content: string, age: number, httpOnly: boolean) =>
    [
      `${name}=${content}`,
      "Path=/",
      `Max-Age=${age}`,
      "SameSite=Lax",
      ...(httpOnly ? ["HttpOnly"] : []),
      ...(secure ? ["Secure"] : []),
    ].join("; ");
  response.headers.append("Set-Cookie", cookie(FRONT_DOOR_PASS_COOKIE, value, maxAge, true));
  response.headers.append("Set-Cookie", cookie(FRONT_DOOR_MARKER_COOKIE, "1", 30 * 24 * 3600, false));
  response.headers.append(
    "Set-Cookie",
    cookie(FRONT_DOOR_END_COOKIE, `${kind}.${Date.now() + maxAge * 1000}`, maxAge, false),
  );
  return response;
}

export async function POST(request: NextRequest) {
  if (!frontDoorRequired()) return answer(204);
  const secret = frontDoorSecret();
  if (!secret) return answer(503, "Sign-in is not set up on this server yet. Tell the BedChart coordinator.");
  let body: { token?: string; demoCode?: string };
  try {
    const parsed = await readFrontDoorBody(request);
    if (!parsed.ok) {
      const response = answer(
        parsed.status,
        parsed.status === 413
          ? "Sign-in request is too large."
          : parsed.status === 408
            ? "Sign-in request took too long. Try again."
            : parsed.status === 429
              ? "Too many pending sign-in requests. Try again shortly."
              : "Sign in again.",
      );
      if (parsed.status === 429) response.headers.set("Retry-After", "5");
      return response;
    }
    const checked = z
      .union([
        z.object({ token: z.string().min(1).max(8192) }).strict(),
        z.object({ demoCode: z.string().min(1).max(256) }).strict(),
      ])
      .safeParse(parsed.value);
    if (!checked.success) return answer(400, "Sign in again.");
    body = checked.data;
  } catch {
    return answer(400, "Sign in again.");
  }
  const now = Date.now();

  if (typeof body.demoCode === "string") {
    // The signed-in site never opens with a demo code: only an account opens it.
    if (process.env.NEXT_PUBLIC_WARD_SHARED_ENABLED === "true") return answer(400, "Sign in with your account.");
    const address = edgeAddress(request.headers);
    const reserved = reserveDemoTry(address, now);
    // Past this address's limit the code is never looked at, so a right and a wrong guess get the
    // same pause and the answer says nothing about the code (M1).
    if (reserved.refused) return tooManyTries();
    // Under its own limit the code is checked first, so the cap across all addresses pauses only
    // wrong codes and the right code still opens the door (SEC-1).
    if (!(await demoCodeMatches(body.demoCode))) {
      if (reserved.overCap) return tooManyTries();
      return answer(401, "That demo code is not right. Check it and try again.");
    }
    reserved.release();
    const pass = await issuePass(secret, { kind: "demo", hours: DEMO_PASS_HOURS }, now);
    return withPass(request, pass.value, pass.maxAge, "demo");
  }

  if (typeof body.token !== "string" || body.token.length > 8_192) return answer(400, "Sign in again.");
  // Only a proxy-verified address keys the account check (D-446). With no trusted proxy listed the
  // address is caller-written, so the check stays keyed on the claimed subject alone.
  const trustedProxies = trustedProxyAddressesFromEnv();
  const verifiedAddress = trustedProxies.length > 0 ? edgeAddress(request.headers, trustedProxies) : "unknown";
  const account = await checkFrontDoorAccount(body.token, verifiedAddress === "unknown" ? undefined : verifiedAddress);
  if (account === "malformed") return answer(400, "Sign in again.");
  if (account === "rate-limited") {
    const response = answer(429, "Too many sign-in checks. Wait a minute, then try again.");
    response.headers.set("Retry-After", "60");
    return response;
  }
  if (account === "refused") return answer(401, "Your sign-in was not accepted. Sign in again.");
  if (account === "unavailable") return answer(503, "The sign-in service is busy. Try again in a moment.");
  const acceptedAt = Date.now();
  const endsBy = signInEndsAt(body.token);
  if (endsBy !== null && endsBy <= acceptedAt)
    return answer(401, "Your sign-in has reached its 12-hour limit. Sign in again.");
  const pass = await issuePass(
    secret,
    { kind: "account", subject: account.id, hours: ACCOUNT_PASS_HOURS, endsBy },
    acceptedAt,
  );
  // Signing is asynchronous too. Never acknowledge a known-expired or zero-age cookie.
  const expiresAt = Math.min(acceptedAt + ACCOUNT_PASS_HOURS * 3_600_000, endsBy ?? Infinity);
  const maxAge = Math.min(pass.maxAge, Math.floor((expiresAt - Date.now()) / 1000));
  if (maxAge <= 0) return answer(401, "Your sign-in has reached its 12-hour limit. Sign in again.");
  return withPass(request, pass.value, maxAge, "account");
}

export function DELETE(request: NextRequest) {
  const response = answer(204);
  const secure = secureCookie(request) ? "; Secure" : "";
  response.headers.append(
    "Set-Cookie",
    `${FRONT_DOOR_PASS_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secure}`,
  );
  // Live audit item 19: the readable marker goes with the pass, so nothing stays after sign-out.
  response.headers.append("Set-Cookie", `${FRONT_DOOR_MARKER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`);
  response.headers.append("Set-Cookie", `${FRONT_DOOR_END_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`);
  return response;
}
