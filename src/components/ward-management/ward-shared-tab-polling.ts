import { startWardPolling } from "./ward-shared-polling";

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
          if (!lock || closed || options.visible() || Date.now() - foregroundRequestedAt < 3000) return "skipped";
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
