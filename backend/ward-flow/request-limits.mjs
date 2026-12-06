// @ts-check
/**
 * Audit M53: per-account request limits for routes a signed-in account could call in a loop.
 * A fixed window per key, held in this process only (one replica, see processCacheNotice). The key
 * map is bounded so many accounts cannot grow memory without limit: when full, only a key whose
 * window has ended makes room, so a new key cannot reset a busy one.
 *
 * A limit is checked before any work is done, so a refused request changed nothing and the same
 * request can be sent again after Retry-After.
 */

/** Phone alert sign-ups: a person turns alerts on by hand, so 30 in 10 minutes is far above use. */
export const PUSH_SUBSCRIBE_LIMIT = Object.freeze({ limit: 30, windowMs: 10 * 60_000 });
/**
 * Saves (/v1/workspace/commands) per account. A busy desk saves a few times a minute and a queued
 * burst sends one after another, so 600 in 5 minutes (two a second, sustained) is far above a
 * shift's use while still stopping a loop. The browser keeps a refused save and sends it again
 * after Retry-After (ward-shared-client.ts), so a refusal never drops accepted work.
 */
export const COMMAND_LIMIT = Object.freeze({ limit: 600, windowMs: 5 * 60_000 });
/**
 * S5: reads per account (the board, archive, audit, access lists and every other GET). The browser
 * polls every few seconds and a desk opens many records, so 3,000 in 5 minutes (ten a second,
 * sustained) is far above a shift's use and a demo, while still stopping a tight loop. A refused read
 * answers 429 with Retry-After, which the app already treats as "busy, trying again".
 */
export const READ_LIMIT = Object.freeze({ limit: 3_000, windowMs: 5 * 60_000 });
const MAX_KEYS = 5_000;

/**
 * @param {{ limit: number, windowMs: number, maxKeys?: number, now?: () => number }} options
 * @returns {(key: string) => { allowed: true } | { allowed: false, retryAfterSeconds: number }}
 */
export function createWindowLimiter({ limit, windowMs, maxKeys = MAX_KEYS, now = () => Date.now() }) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("A request limit needs a whole number above 0");
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new Error("A request limit needs a window above 0");
  /** @type {Map<string, { start: number, count: number }>} */
  const windows = new Map();
  return (key) => {
    const at = now();
    let entry = windows.get(key);
    if (entry && at - entry.start >= windowMs) {
      windows.delete(key);
      entry = undefined;
    }
    if (!entry) {
      if (windows.size >= maxKeys) {
        const [oldestKey, oldest] = windows.entries().next().value ?? [];
        if (oldest && at - oldest.start < windowMs)
          return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest.start + windowMs - at) / 1000)) };
        if (oldestKey !== undefined) windows.delete(oldestKey);
      }
      windows.set(key, { start: at, count: 1 });
      return { allowed: true };
    }
    if (entry.count >= limit)
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.start + windowMs - at) / 1000)) };
    entry.count++;
    return { allowed: true };
  };
}
