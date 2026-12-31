"use client";

import { useContext, useEffect, useState } from "react";

import { SharedSessionContext } from "@/components/ward-management/shell/ward-shared-session-context";
import { alsoOpenLine } from "@/components/ward-management/ward-referral-open";

import styles from "./referral-worked-on.module.css";

/** How often an open referral says it is still open. The server drops a desk after 75 seconds. */
const STILL_OPEN_MS = 30_000;

/**
 * FR-14 (Josh, card 14): "Also open on: Bed coordinator" while another account has this referral
 * open. Desk roles only, never a name, and never a lock. Signed-in shared workspace only: the demo
 * is one browser, so it says nothing there. A hidden tab stops counting as open.
 */
export function ReferralAlsoOpen({ id }: { id: string }) {
  const session = useContext(SharedSessionContext);
  const ask = session?.referralOpen;
  const [answer, setAnswer] = useState<{ id: string; roles: readonly string[] }>();
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const say = () => {
      if (document.visibilityState === "hidden") return;
      void ask(id).then((roles) => {
        if (live) setAnswer({ id, roles });
      });
    };
    say();
    const timer = window.setInterval(say, STILL_OPEN_MS);
    document.addEventListener("visibilitychange", say);
    return () => {
      live = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", say);
    };
  }, [ask, id]);
  const line = ask && answer?.id === id ? alsoOpenLine(answer.roles) : undefined;
  return line ? (
    <p className={styles.note} data-testid="ward-referral-also-open">
      {line}
    </p>
  ) : null;
}
