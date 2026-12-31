"use client";

import { useId, useState } from "react";
import { KeyRound } from "lucide-react";

import { DEMO_PASS_HOURS } from "@/lib/front-door-pass";

import { FrontDoor, FrontDoorStatus, publicDemoUrl, type AccountLabel } from "./front-door";
import { Arrow, DoorBanner, DoorScreen, SessionNote, Spinner, useEmptyBox } from "./front-door-parts";
import { requestFrontDoorPass } from "./front-door-pass-client";
import { useFrontDoorAuth } from "./use-front-door-auth";
import styles from "./front-door.module.css";

/**
 * The /sign-in page, reached only when the front door is switched on. The signed-in site signs in
 * with an account; the public demo opens with a demo code. Either way the page then opens `next`,
 * which the server has already checked is a Ward Flow address.
 */
export function FrontDoorPage({
  next,
  mode,
  tv,
  accountLabel,
  demoFirst,
}: {
  next: string;
  mode: "account" | "demo-code";
  tv: boolean;
  accountLabel?: AccountLabel;
  demoFirst?: boolean;
}) {
  return mode === "demo-code" ? (
    <DemoCodeDoor next={next} />
  ) : (
    <AccountDoor next={next} tv={tv} accountLabel={accountLabel} demoFirst={demoFirst} />
  );
}

function AccountDoor({
  next,
  tv,
  accountLabel,
  demoFirst,
}: {
  next: string;
  tv: boolean;
  accountLabel?: AccountLabel;
  demoFirst?: boolean;
}) {
  const { phase, form } = useFrontDoorAuth(next);
  if (phase !== "ready")
    return (
      <FrontDoorStatus
        title="Opening BedChart"
        status={
          phase === "checking"
            ? "Checking your sign-in. This usually takes a few seconds."
            : "Signed in. Opening your home page."
        }
      />
    );
  return (
    <FrontDoor
      form={form}
      tv={tv}
      demoUrl={tv ? null : publicDemoUrl()}
      accountLabel={accountLabel}
      demoFirst={demoFirst}
    />
  );
}

function DemoCodeDoor({ next }: { next: string }) {
  const uid = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ title: string; body: string } | null>(null);
  const box = useEmptyBox("Demo code");
  return (
    <DoorScreen label="BedChart demo" note={problem !== null} demo>
      <div className={styles.card}>
        <form
          data-leave-free=""
          className={styles.form}
          aria-busy={busy || undefined}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            setProblem(null);
            const response = await requestFrontDoorPass({ demoCode: code });
            if (response?.ok) {
              window.location.replace(next);
              return;
            }
            const said = (await response?.json().catch(() => null)) as { error?: unknown } | null;
            setBusy(false);
            setProblem(
              response?.status === 401
                ? { title: "That demo code is not right.", body: "Check it and try again." }
                : {
                    title: response ? "The demo did not open." : "No connection.",
                    body:
                      typeof said?.error === "string"
                        ? said.error
                        : "Check your connection, then try again in a moment.",
                  },
            );
          }}
        >
          <span className={styles.demoBadge}>
            <i aria-hidden="true" />
            Public demo
          </span>
          <header className={styles.cardHead}>
            <h1>Explore the demo</h1>
            <p>Enter the demo code you were given.</p>
          </header>
          {problem && (
            <DoorBanner id={`${uid}-problem`} tone="danger" icon="alert" title={problem.title} body={problem.body} />
          )}
          <div className={styles.field}>
            <label htmlFor={`${uid}-code`}>Demo code</label>
            <div className={styles.inwrap}>
              <span className={styles.lead}>
                <KeyRound aria-hidden="true" />
              </span>
              <input
                className={`${styles.input} ${styles.mono}`}
                id={`${uid}-code`}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={code}
                onChange={(event) => {
                  box.clear();
                  setCode(event.target.value);
                }}
                onInvalid={box.onInvalid}
                required
                maxLength={64}
                disabled={busy}
                aria-invalid={problem !== null || box.empty || undefined}
                // Live walk 16 Nov 2026: the wrong-code message is the field's description.
                aria-describedby={box.empty ? box.id : problem !== null ? `${uid}-problem` : undefined}
              />
            </div>
            {box.message}
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>
            {busy ? (
              <>
                <Spinner />
                Opening…
              </>
            ) : (
              <>
                Open the demo
                <Arrow />
              </>
            )}
          </button>
          <SessionNote>
            A code opens the demo in this browser for {DEMO_PASS_HOURS} hours. Changes are kept in this tab when you
            reload. Typed text is not kept.
          </SessionNote>
        </form>
      </div>
    </DoorScreen>
  );
}
