/**
 * The demo code's brute-force guard for `POST /api/session` (Q371, 3 November 2026). In memory, per
 * server process.
 */

import { isIP } from "node:net";

import { logger } from "@/lib/logger";

/**
 * A few wrong tries per address, then a pause, so a demo code cannot be guessed by brute force. The
 * address comes from a trusted hop only (A4-02), the same rule as the backend's `clientAddress`. A
 * cap across all addresses slows a guesser who rotates addresses: once it is reached, a wrong code
 * is refused with a pause, but the right code still opens the door, so one caller cannot lock every
 * presenter out (SEC-1, 5 November 2026). Every such try still counts against its own address, so
 * each address keeps its ten guesses.
 *
 * An address past its own limit, or a new address when the table is full, is refused before the
 * code is looked at (M1, 15 December 2026). Checking the code there, as L1 and M53 did, answered
 * every further guess with "right" or "wrong" and never counted it, so one address could guess
 * without end. A full table refuses new addresses instead of forgetting everyone's count.
 */
const WRONG_TRY_LIMIT = 10;
const WRONG_TRY_WINDOW_MS = 10 * 60_000;
const ALL_WRONG_TRY_LIMIT = 200;
const ADDRESS_TABLE_LIMIT = 5_000;
const wrongTries = new Map<string, { count: number; since: number }>();
let allWrongTries = { count: 0, since: 0 };

let warnedIgnoredProxyList = false;

/**
 * Proxies whose forwarding headers may be trusted, from `WARD_TRUSTED_PROXY_ADDRESSES`.
 * Each entry must be a literal IP address or `*`; anything else is ignored, as on the backend.
 * `*` requires verified proxy-only ingress that overwrites those headers and prevents direct access.
 *
 * On the Next service only `*` means anything (#1615, 12 November 2026): the session route has no
 * socket address to match a listed IP against, so a list without `*` would key every caller as
 * `"unknown"` and ten wrong tries would refuse every presenter. Such a list is ignored, with one
 * warning per process, and the D-147 no-proxy keying applies. The backend still honours IP lists.
 */
export function trustedProxyAddressesFromEnv(
  env: NodeJS.Dict<string | undefined> = process.env,
  warn: (message: string, context: Record<string, unknown>) => void = logger.warn,
): string[] {
  const listed = (env.WARD_TRUSTED_PROXY_ADDRESSES ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((address) => address === "*" || isIP(address) !== 0);
  if (listed.includes("*")) return ["*"];
  if (listed.length > 0 && !warnedIgnoredProxyList) {
    warnedIgnoredProxyList = true;
    warn("ward_front_door_config_warning", {
      setting: "WARD_TRUSTED_PROXY_ADDRESSES",
      detail: "The Next service has no socket address, so only * applies here; the IP list is ignored.",
    });
  }
  return [];
}

/**
 * The address the demo-code limit is keyed on, mirroring the backend's `clientAddress`.
 * `X-Real-IP`, else the last `X-Forwarded-For` hop, is read only when the socket peer is a listed
 * trusted proxy, or `*` is listed. Otherwise the socket address, or `"unknown"` when the Next route
 * has no socket, so a caller cannot choose their bucket by sending a header.
 *
 * Fallback (D-147): while `WARD_TRUSTED_PROXY_ADDRESSES` names no proxy, the key stays the edge's
 * `X-Real-IP`, else the last `X-Forwarded-For` hop, as before A4-02. The Next route has no socket,
 * so the strict rule would put every caller in one `"unknown"` bucket, and ten wrong tries from
 * anyone would refuse every presenter. Nothing is logged for the fallback itself;
 * `trustedProxyAddressesFromEnv` logs once when it drops an IP-only list for the same reason.
 */
export function edgeAddress(
  headers: Headers,
  trustedProxyAddresses: readonly string[] = trustedProxyAddressesFromEnv(),
  socketAddress = "unknown",
): string {
  if (trustedProxyAddresses.length === 0) return forwardedAddress(headers) || "unknown";
  const socket = (socketAddress || "unknown").replace(/^::ffff:/i, "").slice(0, 64) || "unknown";
  if (!trustedProxyAddresses.includes("*") && !trustedProxyAddresses.includes(socket)) return socket;
  return forwardedAddress(headers) || socket;
}

/** `X-Real-IP`, else the last `X-Forwarded-For` hop, capped at 64 characters; "" when neither is sent. */
function forwardedAddress(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return (real || last || "").slice(0, 64);
}

function pruneWrongTries(now: number) {
  for (const [address, entry] of wrongTries) if (now - entry.since > WRONG_TRY_WINDOW_MS) wrongTries.delete(address);
}
function overAllAddressCap(now: number): boolean {
  return now - allWrongTries.since <= WRONG_TRY_WINDOW_MS && allWrongTries.count >= ALL_WRONG_TRY_LIMIT;
}
/** "limited": this address has had too many wrong tries. "full": a new address, and no room to count it. */
function tryLimit(address: string, now: number): "limited" | "full" | null {
  const entry = wrongTries.get(address);
  if (!entry || now - entry.since > WRONG_TRY_WINDOW_MS) {
    if (wrongTries.size < ADDRESS_TABLE_LIMIT) return null;
    pruneWrongTries(now);
    return wrongTries.size >= ADDRESS_TABLE_LIMIT ? "full" : null;
  }
  return entry.count >= WRONG_TRY_LIMIT ? "limited" : null;
}
function countWrongTry(address: string, now: number) {
  if (now - allWrongTries.since > WRONG_TRY_WINDOW_MS) allWrongTries = { count: 1, since: now };
  else allWrongTries.count += 1;
  const entry = wrongTries.get(address);
  if (!entry || now - entry.since > WRONG_TRY_WINDOW_MS) {
    if (wrongTries.size >= ADDRESS_TABLE_LIMIT) pruneWrongTries(now);
    if (wrongTries.size < ADDRESS_TABLE_LIMIT) wrongTries.set(address, { count: 1, since: now });
  } else entry.count += 1;
}

/** Test hook: forget every wrong try. */
export function resetWrongTriesForTests() {
  wrongTries.clear();
  warnedIgnoredProxyList = false;
  allWrongTries = { count: 0, since: 0 };
}

/**
 * A reserved try. `refused`: refuse with a pause before the code is checked, because this address
 * has had too many wrong tries, or the address table is full so this new address cannot be
 * counted. `overCap`: refuse a wrong code with a pause, because wrong tries across all addresses
 * hit the cap, while the right code still opens (SEC-1).
 */
export type DemoTry = { release: () => void; refused: boolean; overCap: boolean };

/**
 * Reserve before awaiting verification; only a confirmed correct code releases the slot. A refused
 * try must be answered without checking the code, the same whether it was right or wrong (M1, 15
 * December 2026), and adds no further count. Otherwise the try is counted, the caller checks the
 * code, and the right code releases the slot again (M53, 10 November 2026).
 */
export function reserveDemoTry(address: string, now: number): DemoTry {
  if (tryLimit(address, now) !== null) return { release: () => undefined, refused: true, overCap: true };
  const overCap = overAllAddressCap(now);
  countWrongTry(address, now);
  const entry = wrongTries.get(address);
  const total = allWrongTries;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    // A released slot holds no attempt, so drop an emptied entry and reset an emptied window.
    if (entry && wrongTries.get(address) === entry) {
      entry.count = Math.max(0, entry.count - 1);
      if (entry.count === 0) wrongTries.delete(address);
    }
    if (allWrongTries === total) {
      total.count = Math.max(0, total.count - 1);
      if (total.count === 0) allWrongTries = { count: 0, since: 0 };
    }
  };
  return { release, refused: false, overCap };
}
