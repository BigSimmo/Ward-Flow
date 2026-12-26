"use client";

import { useContext } from "react";
import { FRONT_DOOR_SIGN_IN_PATH } from "@/lib/front-door-pass";
import { perthClockTime } from "@/components/ward-management/ward-clock";
import { useLeaveDemo } from "./leave-demo";
import { SharedSessionContext } from "./ward-shared-session-context";
import type { SignInEnd } from "./ward-sign-in-ending";
import styles from "./ward-sign-in-ending.module.css";

/** L2-2 (approved 1 Dec 2026): Perth time with am or pm, as every other clock on screen says it. */
function clock(ms: number): string {
  return perthClockTime(new Date(ms));
}

/**
 * A neutral strip 10 minutes before the sign-in limit (8 hours for a demo code) ends the session.
 * The 12-hour limit counts from the account's first sign-in, so only a real sign-out starts a new
 * one: the strip's action signs out (or ends the demo code) and opens the sign-in page.
 */
export function WardSignInEndingStrip({ end }: { end: SignInEnd }) {
  const session = useContext(SharedSessionContext);
  const leaveDemo = useLeaveDemo();
  const demo = end.kind === "demo";
  const again = demo ? (
    <button type="button" className={styles.again} onClick={leaveDemo}>
      enter the code again
    </button>
  ) : session ? (
    <button type="button" className={styles.again} onClick={() => session.signOut()}>
      sign out and sign in again
    </button>
  ) : (
    <a href={FRONT_DOOR_SIGN_IN_PATH}>sign in again</a>
  );
  return (
    <p className={styles.strip} role="status" data-testid="ward-sign-in-ending">
      {demo ? "The demo code ends" : "Your sign-in ends"} at {clock(end.endsAt)}. Send what you are doing, then {again}.
      Unsent text is kept if you sign back in, and cleared if you sign out.
    </p>
  );
}
