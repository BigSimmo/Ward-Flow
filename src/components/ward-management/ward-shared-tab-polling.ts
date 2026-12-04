import { startWardPolling, WARD_FOREGROUND_POLL_MS } from "./ward-shared-polling";
import type { SharedSnapshot, SharedView } from "./ward-shared-client-types";

/** The server's receipt scope binds the actor, workspace, role and sign-in. */
export function wardTabPollingScope(view: SharedView, authenticatedActor: string | null | undefined) {
  const { actorId, snapshot, receiptScope, accessUntil } = view;
  if (
    !actorId ||
    actorId !== authenticatedActor ||
    !receiptScope ||
    !/^[a-f0-9]{64}$/.test(receiptScope) ||
    !snapshot?.accessContext ||
    (Number.isFinite(accessUntil) && accessUntil! <= Date.now()) ||
    // The TV must keep its separately labelled server-side list-read audit.
    globalThis.location?.pathname.startsWith("/bedchart/bed-meeting")
  )
    return null;
  return `${receiptScope}:${snapshot.accessContext}`;
}

export function readWardPeerPoll(
  value: unknown,
  scope: string | null,
  view: SharedView,
  restoreMarker?: string | null,
) {
  const { snapshot } = view;
  if (!snapshot || !scope || !value || typeof value !== "object" || !("scope" in value) || value.scope !== scope)
    return null;
  if ("unavailable" in value && value.unavailable === true) return "unavailable";
  if (!("reply" in value) || !value.reply || typeof value.reply !== "object") return null;
  const reply = value.reply as Record<string, unknown>;
  const board = reply.snapshot as SharedSnapshot | undefined;
  const revision = reply.notModified === true ? reply.revision : board?.revision;
  const incomingRestore = typeof reply.restoreMarker === "string" ? reply.restoreMarker : null;
  if (
    reply.receiptScope !== view.receiptScope ||
    reply.actorId !== view.actorId ||
    reply.workingAs !== view.workingAs ||
    reply.workspaceId !== view.workspaceId ||
    !Number.isSafeInteger(revision) ||
    (Number(revision) < snapshot.revision && incomingRestore === restoreMarker) ||
    (reply.notModified !== true && board?.accessContext !== snapshot.accessContext)
  )
    return null;
  // A read missed while this tab saves needs an authenticated catch-up before a new clock anchor.
  return reply.notModified === true && revision !== snapshot.revision ? "refresh" : reply;
}

type Polling = ReturnType<typeof startWardPolling>;
type Options = Parameters<typeof startWardPolling>[0] & {
  receive: (value: unknown) => void;
  abortRead: () => void;
  onVisibility: (listener: () => void) => () => void;
  locks?: Pick<LockManager, "request">;
  channel?: (name: string) => Pick<BroadcastChannel, "onmessage" | "postMessage" | "close">;
};

/** Use a single foreground poller for one server-verified session and working scope. */
export function startWardTabPolling(options: Options) {
  const locks = options.locks ?? globalThis.navigator?.locks;
  const channelFactory =
    options.channel ?? (typeof BroadcastChannel === "function" ? (name) => new BroadcastChannel(name) : undefined);
  let active: Polling = startWardPolling(options);
  let posted: ((message: unknown) => void) | undefined;
  let detach: (() => void) | undefined;
  let bound: string | null = null;

  function bind(scope: string | null) {
    if (scope === bound) return;
    detach?.();
    detach = undefined;
    active.stop();
    posted = undefined;
    bound = scope;
    if (!scope || !locks || !channelFactory) {
      active = startWardPolling(options);
      return;
    }

    const name = `ward-flow-workspace-poll:${scope}`;
    let channel: ReturnType<NonNullable<Options["channel"]>>;
    try {
      channel = channelFactory(name);
    } catch {
      active = startWardPolling(options);
      return;
    }
    const send = (value: unknown) => channel.postMessage({ poll: value });
    let claim: AbortController | undefined;
    let release: (() => void) | undefined;
    let releaseBackground: (() => void) | undefined;
    let foregroundRequestedAt = -Infinity;
    let closed = false;
    const stopBackground = () => {
      if (!releaseBackground) return;
      posted = undefined;
      options.abortRead();
      releaseBackground();
      releaseBackground = undefined;
    };
    channel.onmessage = ({ data }) => {
      if (data?.foreground === true) {
        foregroundRequestedAt = Date.now();
        stopBackground();
      } else if (data && Object.hasOwn(data, "poll")) options.receive(data.poll);
    };
    const giveUp = () => {
      claim?.abort();
      claim = undefined;
      if (release) {
        posted = undefined;
        active.stop();
        options.abortRead();
        release();
        release = undefined;
      }
    };
    const visible = () => {
      if (!options.visible()) {
        giveUp();
        return;
      }
      if (closed || claim) return;
      stopBackground();
      channel.postMessage({ foreground: true });
      const mine = (claim = new AbortController());
      void locks
        .request(name, { signal: mine.signal }, async () => {
          if (closed || mine.signal.aborted) return;
          const holding = new Promise<void>((resolve) => {
            release = resolve;
          });
          posted = send;
          active = startWardPolling(options);
          // Closing or hiding the leader releases the lock immediately. The successor reads now.
          void options.refresh().catch(() => {});
          await holding;
        })
        .catch(() => {
          if (!closed && !mine.signal.aborted) bind(null);
        });
    };
    const unwatch = options.onVisibility(visible);
    // With alerts enabled and no visible leader, a background tab may read under the same lock.
    const background = startWardPolling({
      ...options,
      refresh: async () => {
        if (closed || options.visible()) return "skipped";
        return locks.request(name, { ifAvailable: true }, async (lock) => {
          if (!lock || closed || options.visible() || Date.now() - foregroundRequestedAt < WARD_FOREGROUND_POLL_MS)
            return "skipped";
          let release!: () => void;
          const relinquished = new Promise<"skipped">((resolve) => {
            release = () => resolve("skipped");
          });
          releaseBackground = release;
          posted = send;
          try {
            return await Promise.race([options.refresh(), relinquished]);
          } finally {
            if (releaseBackground === release) {
              releaseBackground = undefined;
              posted = undefined;
            }
          }
        });
      },
    });
    detach = () => {
      closed = true;
      unwatch();
      background.stop();
      giveUp();
      stopBackground();
      channel.close();
    };
    visible();
  }

  return {
    bind,
    /** Authenticated polled replies only. The receiver rechecks its current connection binding. */
    publish(value: unknown) {
      posted?.(value);
    },
    foreground() {
      if (!detach) void options.refresh().catch(() => {});
    },
    refreshed() {
      active.refreshed();
    },
    stop() {
      detach?.();
      active.stop();
    },
  };
}
