"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { FRONT_DOOR_END_COOKIE } from "@/lib/front-door-pass";

/** The words load with the strip, once the end is near, so no page carries them all day. */
const WardSignInEndingStrip = dynamic(
  withLoadRetry(() => import("./ward-sign-in-ending-strip").then((module) => module.WardSignInEndingStrip)),
);

/** R-STRUCT-43 and R-STRUCT-51: the strip shows this long before the sign-in limit (or demo code) ends. */
const SIGN_IN_ENDING_WARNING_MS = 10 * 60_000;

export type SignInEnd = { kind: "account" | "demo"; endsAt: number };

/** Reads the pass's readable end cookie (`account.<ms>` or `demo.<ms>`). Null when absent or unreadable. */
export function readSignInEnd(cookieString: string): SignInEnd | null {
  const entry = cookieString.split(/;\s*/).find((part) => part.startsWith(`${FRONT_DOOR_END_COOKIE}=`));
  const match = /^(account|demo)\.(\d{10,16})$/.exec(entry?.slice(FRONT_DOOR_END_COOKIE.length + 1) ?? "");
  return match ? { kind: match[1] as SignInEnd["kind"], endsAt: Number(match[2]) } : null;
}

/** The end to warn about now, or null when it is not within the warning window or already past. */
export function signInEndingSoon(end: SignInEnd | null, now: number): SignInEnd | null {
  if (!end) return null;
  const left = end.endsAt - now;
  return left > 0 && left <= SIGN_IN_ENDING_WARNING_MS ? end : null;
}

/** Watches the sign-in end and draws the strip for its last 10 minutes. */
export function WardSignInEnding() {
  const [end, setEnd] = useState<SignInEnd | null>(null);
  useEffect(() => {
    const check = () => {
      try {
        setEnd(signInEndingSoon(readSignInEnd(document.cookie), Date.now()));
      } catch {
        setEnd(null);
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, []);
  return end ? <WardSignInEndingStrip end={end} /> : null;
}
