import { afterEach, expect, it, vi } from "vitest";
import { startWardPolling } from "../src/components/ward-management/ward-shared-polling";
import { startWardTabPolling } from "../src/components/ward-management/ward-shared-tab-polling";

afterEach(() => vi.useRealTimers());

it("polls once per visible session and hands over immediately after hiding or closing", async () => {
  vi.useFakeTimers();
  const waiting = new Map<string, Promise<void>>();
  const locks: Pick<LockManager, "request"> = {
    request: async (name: string, options: LockOptions, callback: LockGrantedCallback<unknown>) => {
      const before = waiting.get(name);
      if (before && options.ifAvailable) return callback(null);
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      waiting.set(name, held);
      await before;
      try {
        if (options.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
        return await callback({ name, mode: "exclusive" });
      } finally {
        if (waiting.get(name) === held) waiting.delete(name);
        release();
      }
    },
  } as Pick<LockManager, "request">;
  type TestChannel = Pick<BroadcastChannel, "postMessage" | "close"> & {
    onmessage: ((event: MessageEvent) => void) | null;
  };
  const channels = new Map<string, Set<TestChannel>>();
  const channel = (name: string) => {
    const peers = channels.get(name) ?? new Set();
    channels.set(name, peers);
    const endpoint: TestChannel = {
      onmessage: null,
      postMessage: (data: unknown) => {
        for (const peer of peers) if (peer !== endpoint) peer.onmessage?.(new MessageEvent("message", { data }));
      },
      close: () => {
        peers.delete(endpoint);
      },
    };
    peers.add(endpoint);
    return endpoint;
  };
  const tab = (scope: string, value: string, { initiallyHidden = false, stall = false } = {}) => {
    const receive = vi.fn();
    const abortRead = vi.fn();
    let visible = !initiallyHidden;
    const listeners = new Set<() => void>();
    const refresh = vi.fn(async () => {
      if (stall) return new Promise<boolean>(() => {});
      polling.publish(value);
      return true;
    });
    const polling = startWardTabPolling({
      refresh,
      receive,
      visible: () => visible,
      abortRead,
      hiddenDelay: () => (stall ? 60_000 : undefined),
      locks,
      channel,
      onVisibility: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    });
    polling.bind(scope);
    return {
      refresh,
      receive,
      polling,
      abortRead,
      show: () => {
        visible = true;
        listeners.forEach((listener) => listener());
      },
      hide: () => {
        visible = false;
        listeners.forEach((listener) => listener());
      },
    };
  };
  const first = tab("synthetic-session-one", "first");
  const second = tab("synthetic-session-one", "second");
  const third = tab("synthetic-session-one", "third");
  const other = tab("synthetic-session-two", "other");
  const hidden = tab("synthetic-background-read", "hidden", { initiallyHidden: true, stall: true });
  const foreground = tab("synthetic-background-read", "foreground", { initiallyHidden: true });
  try {
    await vi.advanceTimersByTimeAsync(3_000);
    expect(first.refresh).toHaveBeenCalledTimes(2);
    expect(second.refresh).not.toHaveBeenCalled();
    expect(third.refresh).not.toHaveBeenCalled();
    expect(second.receive.mock.calls).toEqual([["first"], ["first"]]);
    expect(third.receive.mock.calls).toEqual([["first"], ["first"]]);
    expect(other.refresh).toHaveBeenCalledTimes(2);
    expect(other.receive).not.toHaveBeenCalled();
    expect(hidden.refresh).toHaveBeenCalledTimes(1);
    expect(foreground.refresh).not.toHaveBeenCalled();

    foreground.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(hidden.abortRead).toHaveBeenCalledTimes(1);
    expect(foreground.refresh).toHaveBeenCalledTimes(1);

    first.hide();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.refresh).toHaveBeenCalledTimes(1);
    expect(third.receive).toHaveBeenLastCalledWith("second");

    second.polling.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(third.refresh).toHaveBeenCalledTimes(1);
    expect(first.receive).toHaveBeenLastCalledWith("third");
    expect(other.receive).not.toHaveBeenCalled();
  } finally {
    for (const open of [first, second, third, other, hidden, foreground]) open.polling.stop();
  }
});
it("backs failed reads off to15and60seconds, then restores three seconds after success", async () => {
  vi.useFakeTimers();
  const refresh = vi
    .fn<() => Promise<boolean>>()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(false)
    .mockResolvedValue(true);
  const polling = startWardPolling({ refresh, visible: () => true, random: () => 0.5 });
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(14_999);
  expect(refresh).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(refresh).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(refresh).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(4);
  polling.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(refresh).toHaveBeenCalledTimes(4);
});
it("does not poll hidden tabs; a successful manual read resets an outage delay", async () => {
  vi.useFakeTimers();
  let visible = false;
  const refresh = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);
  const polling = startWardPolling({ refresh, visible: () => visible, random: () => 0.5 });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(refresh).not.toHaveBeenCalled();
  visible = true;
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(1);
  polling.refreshed();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(2);
  polling.stop();
});
// SD-04 (audit, 5 Nov 2026): a read skipped because a save was in flight is not a failed read, so a
// slow save that then fails does not leave the board unread for a minute.
it("keeps the three-second cadence when reads are skipped during a save", async () => {
  vi.useFakeTimers();
  const refresh = vi
    .fn<() => Promise<boolean | "skipped">>()
    .mockResolvedValueOnce("skipped")
    .mockResolvedValueOnce("skipped")
    .mockResolvedValueOnce("skipped")
    .mockResolvedValue(true);
  const polling = startWardPolling({ refresh, visible: () => true, random: () => 0.5 });
  await vi.advanceTimersByTimeAsync(9_000);
  expect(refresh).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(4);
  polling.stop();
});
it("a skipped read neither clears nor deepens an outage delay", async () => {
  vi.useFakeTimers();
  const refresh = vi
    .fn<() => Promise<boolean | "skipped">>()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce("skipped")
    .mockResolvedValue(true);
  const polling = startWardPolling({ refresh, visible: () => true, random: () => 0.5 });
  await vi.advanceTimersByTimeAsync(3_000);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(refresh).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(14_999);
  expect(refresh).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(refresh).toHaveBeenCalledTimes(3);
  polling.stop();
});
// Performance audit (11 Nov 2026): a hidden tab parks the poller instead of waking every three
// seconds to re-check visibility, and becoming visible restarts the normal cadence.
it("schedules no timer while hidden and restarts the cadence when the tab is shown", async () => {
  vi.useFakeTimers();
  let visible = false;
  let listener: (() => void) | null = null;
  const refresh = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  const polling = startWardPolling({
    refresh,
    visible: () => visible,
    onVisible: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  });
  await vi.advanceTimersByTimeAsync(3_000);
  expect(listener).not.toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(refresh).not.toHaveBeenCalled();
  visible = true;
  listener!();
  expect(listener).toBeNull();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(1);
  polling.stop();
  expect(vi.getTimerCount()).toBe(0);
});
// Item 15 (30 Nov 2026 rulings, R10): with desktop alerts on, a hidden tab keeps reading about once a minute.
it("reads a hidden tab once a minute while a hidden cadence is given, and parks it otherwise", async () => {
  vi.useFakeTimers();
  let visible = false;
  let alertsOn = true;
  let show: (() => void) | undefined;
  const refresh = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  const polling = startWardPolling({
    refresh,
    visible: () => visible,
    hiddenDelay: () => (alertsOn ? 60_000 : undefined),
    onVisible: (listener) => {
      show = listener;
      return () => {
        show = undefined;
      };
    },
  });
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(59_999);
  expect(refresh).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(refresh).toHaveBeenCalledTimes(2);
  // Shown again: the three-second cadence comes back at once.
  visible = true;
  show?.();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(refresh).toHaveBeenCalledTimes(3);
  // Alerts off and hidden: parked, as before.
  visible = false;
  alertsOn = false;
  await vi.advanceTimersByTimeAsync(3_000);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(refresh).toHaveBeenCalledTimes(3);
  polling.stop();
});
