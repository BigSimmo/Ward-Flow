import { saveProblem } from "./ward-save-failure";
import type { WardFlowEvent } from "./ward-flow-events";
import type { SharedSnapshot, SharedView } from "./ward-shared-client-types";
import type { OwnCommandReceipt } from "./ward-own-command-receipt";
import { payloadUnchanged } from "./ward-shared-client-reuse";

export { notModifiedUpdate, onDeviceClock, serverClockLead } from "./ward-shared-clock";

/**
 * H-0304: `AbortSignal.any` is missing from older Safari (before 17.4), where it threw and every
 * shared request failed. This uses it when present, otherwise one controller that follows the
 * first signal to abort and then lets go of every listener.
 */
export function anySignal(signals: readonly AbortSignal[]): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any([...signals]);
  const controller = new AbortController();
  const aborted = signals.find((signal) => signal.aborted);
  if (aborted) {
    controller.abort(aborted.reason);
    return controller.signal;
  }
  const stop = () => {
    for (const signal of signals) signal.removeEventListener("abort", follow);
  };
  function follow(this: AbortSignal) {
    stop();
    controller.abort(this.reason);
  }
  for (const signal of signals) signal.addEventListener("abort", follow, { once: true });
  return controller.signal;
}

/**
 * Settles with `promise`, or rejects with an AbortError as soon as `signal` aborts. Only the shared
 * client's sign-in token wait uses it, so it also gives that wait its own deadline (15 s, as long as
 * a request may take): a token step that never answers ends in the normal "not refreshed" retry
 * instead of an endless spinner (live audit item 14).
 */
export function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined, ms = 15_000): Promise<T> {
  if (signal?.aborted) {
    // Cancellation settles the caller, but the token request can still reject later.
    void promise.catch(() => {});
    return Promise.reject(new DOMException("The poll was stopped", "AbortError"));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  return new Promise<T>((resolve, reject) => {
    onAbort = () => reject(new DOMException("The poll was stopped", "AbortError"));
    signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => reject(new Error("Sign-in check timed out")), ms);
    // A late answer or failure after either stop is observed here and dropped.
    promise.then(resolve, reject);
  }).finally(() => {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  });
}

/** The engine's refusal as a sentence: capitalised, ending in a full stop. */
export function sentence(reason: string): string {
  const trimmed = reason.trim();
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}`.replace(/[.!?…]?$/u, (end) => end || ".");
}

/** What the desk reads when the server refuses its change for any reason but a conflict (409). */
export function refusalText(
  status: number,
  value: { code?: unknown; error?: unknown; snapshot?: { demoControls?: boolean } | null } | null | undefined,
  demo: boolean,
): string {
  const reason = typeof value?.error === "string" ? value.error : undefined;
  if (value?.code === "scope" && reason !== undefined) return `${reason} Nothing was changed.`;
  // D-757: "request-ended" already says that nothing was saved.
  if ((value?.code === "role-ended" || value?.code === "request-ended") && reason !== undefined) return reason;
  if (demo && value?.snapshot?.demoControls === false) return saveProblem("demoControlsOff");
  // Audit F-08: the workflow's own reason, as the local board shows it.
  if (status === 422 && reason?.trim()) return `${sentence(reason)} Nothing was changed.`;
  return saveProblem(status === 413 && value?.code === "workspace-full" ? "boardFull" : "refused");
}
/**
 * Audit F-01: a referral's chart files never leave this device in shared mode. The shared board
 * keeps each file's name, type and size; the server drops any file content an older client sends.
 */
export function withoutChartContent(event: WardFlowEvent): WardFlowEvent {
  if (event.type !== "RECEIVE_REFERRAL" || !event.intake?.charts.some((chart) => chart.base64 !== undefined))
    return event;
  return {
    ...event,
    intake: {
      ...event.intake,
      charts: event.intake.charts.map((chart) => {
        const kept = { ...chart };
        delete kept.base64;
        return kept;
      }),
    },
  };
}

/** Validates a returned board without adopting it or clearing uncertain-save recovery. */
export function checkSharedSnapshot(
  snapshot: SharedSnapshot,
  previous: SharedSnapshot["payload"] | null,
  validateState: ((value: unknown) => boolean) | undefined,
): boolean {
  // Audit PS-06: content equal to the payload already held passed the shared-state check then.
  const unchanged = payloadUnchanged(previous, snapshot?.payload);
  if (
    !snapshot ||
    snapshot.dataMode !== "prototype" ||
    !Number.isSafeInteger(snapshot.revision) ||
    snapshot.revision < 1 ||
    !Number.isFinite(snapshot.now) ||
    (snapshot.accessContext !== undefined &&
      (typeof snapshot.accessContext !== "string" || !/^[a-f0-9]{64}$/.test(snapshot.accessContext))) ||
    snapshot.payload?.version !== 1 ||
    !(unchanged || validateState?.(snapshot.payload.state)) ||
    !Number.isFinite(Date.parse(snapshot.payload.dayZero)) ||
    !Number.isFinite(Date.parse(snapshot.payload.startedAt))
  )
    throw new Error("Incompatible workspace data");
  if (Number.isFinite(snapshot.accessUntil) && snapshot.accessUntil! <= Date.now())
    throw new Error("Access verification expired");
  return unchanged;
}

/** HTTP success is no receipt: a reply names its committed revision or carries a valid full board. */
export function checkCommandReceipt(
  value: { commandRevision?: number; snapshot: SharedSnapshot },
  previous: SharedSnapshot["payload"] | null,
  validateState: ((value: unknown) => boolean) | undefined,
) {
  const { commandRevision, snapshot } = value;
  if (commandRevision === undefined || !Number.isSafeInteger(commandRevision) || commandRevision < 1)
    checkSharedSnapshot(snapshot, previous, validateState);
}

const RECEIPT_COMMAND_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A receipt must belong to the session and desk that requested it. */
export function commandReceiptDesk(
  view: SharedView,
  authenticatedActor: string | null | undefined,
  session: readonly [number, number, AbortSignal],
) {
  return [
    ...session,
    authenticatedActor,
    view.actorId,
    view.workingAs,
    view.snapshot?.accessContext,
    view.receiptScope,
  ];
}

export async function boundCommandReceipt(
  commandId: string,
  settle: boolean,
  request: (path: string) => Promise<{ response: Response; value: { receipt?: unknown } | null }>,
  binding: () => readonly unknown[] | null,
): Promise<OwnCommandReceipt | null> {
  const sent = binding();
  if (!RECEIPT_COMMAND_ID.test(commandId) || !sent) throw new Error("The change could not be checked");
  const { response, value } = await request(
    `/v1/workspace/receipt?commandId=${encodeURIComponent(commandId)}${settle ? "&settle=1" : ""}`,
  );
  const { ownCommandReceipt } = await import("./ward-own-command-receipt");
  const current = binding();
  if (!response.ok || !current || sent.some((item, index) => item !== current[index]))
    throw new Error("The workspace or working role changed. Review the current board.");
  return ownCommandReceipt(value?.receipt);
}

export const URGENCY_RECEIPT_UNAVAILABLE =
  "The urgency change is still unconfirmed. Press Retry to check it before entering it again.";

/** A resumed save has no active caller to start the legacy two-step save. */
export function legacyUrgencyOutcome(outcome: OwnCommandReceipt["outcome"]) {
  if (outcome === "refused") {
    const recovery =
      "The urgency change was not saved. Review the refreshed board and submit it again if still needed.";
    return { status: "refused" as const, message: recovery, recovery };
  }
  if (outcome === "partly") {
    const recovery = "The urgency change was partially saved. Review the refreshed board before acting again.";
    return { status: "accepted" as const, partly: recovery, recovery };
  }
  return {
    status: "accepted" as const,
    recovery: "The urgency change was saved. Review the refreshed board before acting again.",
  };
}

export function trackWorkspaceReads() {
  let active: Promise<void> | null = null;
  return {
    get active() {
      return active;
    },
    async track(read: Promise<void>) {
      active = read;
      try {
        await read;
      } finally {
        if (active === read) active = null;
      }
    },
  };
}
