import type { WardFlowEvent } from "./ward-flow-events";
import type { SharedSnapshot } from "./ward-shared-client-types";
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
