// @ts-check
// Phone push for three kinds of new item: act-now (red) rows, an officer's transport jobs and a
// community team's updates, each in its own notification slot (tag). Off unless all three VAPID settings are
// present.
//
// Lock screens are visible to anyone nearby, so a push carries counts, the hospital site and a
// fixed page path only: never a patient name, UMRN, Ward Flow id, diagnosis, reason or
// typed text (D-18). The server decides what is sent; the browser never supplies payload text.

import { createECDH } from "node:crypto";
import { bootstrapCoordinators } from "./auth.mjs";

const BASE64URL = /^[A-Za-z0-9_-]+$/;
// Known browser push services. A subscription endpoint is a URL the backend will POST to, so only
// these hosts are accepted; anything else would let a signed-in account aim the server elsewhere.
const PUSH_SERVICE_HOSTS = Object.freeze([
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
]);
export const ALERTS_PATH = "/bedchart/alerts";
const PUSH_TOPIC = "wardflowactnow";
/**
 * Audit M158: the Web Push Topic per notification tag. A push service replaces a message still
 * waiting for an offline phone with a newer one of the same topic, so each kind has its own and a
 * transport job never displaces an undelivered red alert. Unknown tags use the act-now topic.
 */
const PUSH_TOPICS = Object.freeze({
  "ward-flow-act-now": PUSH_TOPIC,
  "ward-flow-jobs": "wardflowjobs",
  "ward-flow-team": "wardflowteam",
});

/** The Web Push Topic for a payload: its kind's own, or the act-now topic. */
export function pushTopic(payload) {
  const tag = payload?.tag;
  return typeof tag === "string" && Object.hasOwn(PUSH_TOPICS, tag) ? PUSH_TOPICS[tag] : PUSH_TOPIC;
}

/**
 * Audit A8-07 (Josh, Nov 2026): the Web Push Urgency for a payload. Only an act-now (red) row is
 * "high", which may wake a sleeping phone at once; transport jobs and team updates are "normal" so
 * they do not wear out attention. Unknown tags are act-now, as for the topic.
 */
export function pushUrgency(payload) {
  return pushTopic(payload) === PUSH_TOPIC ? "high" : "normal";
}
const MAX_SUBSCRIPTIONS_PER_ACCOUNT = 10;

function decodedLength(value) {
  return typeof value === "string" && BASE64URL.test(value) ? Buffer.from(value, "base64url").length : -1;
}

/**
 * Null (feature off) unless all three settings are set; throws when they are set but malformed.
 * When only some are set, push stays off and one startup warning says so (setting name only, never
 * a value), so a missing or misspelt setting is visible without stopping the backend from starting.
 */
export function readPushConfig(env = process.env, log = (event) => console.error(JSON.stringify(event))) {
  const publicKey = env.WARD_FLOW_VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.WARD_FLOW_VAPID_PRIVATE_KEY?.trim();
  const subject = env.WARD_FLOW_VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) {
    if (publicKey || privateKey || subject)
      log({ event: "ward_backend_config_warning", setting: "WARD_FLOW_VAPID", outcome: "push_off" });
    return null;
  }
  const publicBytes = decodedLength(publicKey);
  if (
    publicBytes !== 65 ||
    Buffer.from(publicKey, "base64url")[0] !== 4 ||
    decodedLength(privateKey) !== 32 ||
    !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)
  )
    throw new Error("Invalid phone push configuration");
  // A pasted key from a different pair would sign every push with a key browsers never accepted.
  let derived;
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
    derived = ecdh.getPublicKey();
  } catch {
    throw new Error("Invalid phone push configuration: the VAPID private key is not a P-256 key");
  }
  if (!derived.equals(Buffer.from(publicKey, "base64url")))
    throw new Error("Invalid phone push configuration: the VAPID public and private keys are not a pair");
  return { publicKey, privateKey, subject };
}

/** Whether a base64url uncompressed key is a point on the P-256 curve; only such a key can encrypt. */
function validPoint(value) {
  try {
    const probe = createECDH("prime256v1");
    probe.generateKeys();
    probe.computeSecret(Buffer.from(value, "base64url"));
    return true;
  } catch {
    return false;
  }
}

/** The stored form of a browser PushSubscription, or null when it is not one we accept. */
export function parseSubscription(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { endpoint, keys } = value;
  if (typeof endpoint !== "string" || endpoint.length > 2048 || !keys || typeof keys !== "object") return null;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !PUSH_SERVICE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
  )
    return null;
  // P-256 public key (65 bytes, uncompressed) and a 16-byte auth secret, per RFC 8291.
  if (decodedLength(keys.p256dh) !== 65 || decodedLength(keys.auth) !== 16 || !validPoint(keys.p256dh)) return null;
  return { endpoint: url.href, p256dh: keys.p256dh, auth: keys.auth };
}

/**
 * The act-now items to announce: those active now that were not active at the last evaluation.
 * An item that stays red is announced once; one that clears and later returns is new again,
 * matching the open-tab notifier. Duplicate ids in `current` are announced once.
 */
export function freshAlerts(previousIds, current) {
  const seen = new Set(previousIds);
  return current.filter((alert) => {
    if (seen.has(alert.id)) return false;
    seen.add(alert.id);
    return true;
  });
}

/** A plain act-now row: not an officer's job, a team update or a Pull now request. */
export function isActNowRow(alert) {
  return alert?.kind !== "job" && alert?.kind !== "community" && alert?.kind !== "pull-now";
}

export const OFFICER_PATH = "/bedchart/transport/officer";
/** Q72 (D-685): a team update opens Referrals, which lists it; the path names no team. */
export const REFERRALS_PATH = "/bedchart/referrals";

/**
 * The notification for a batch of new items. Reads only `{ site, kind, ended }` per item, so no
 * identifier can reach the payload even if a caller passes a fuller object. A desk hears the act-now
 * rows it owns, and an officer its jobs or a community team its updates (engine `scopedActNowAlerts`);
 * the delivery pass sends each of those kinds as its own message.
 * `waiting` (optional, act-now only) is the desk's current total of act-now rows; the title then
 * says that total, not the batch size (D-339 item 1). A bare number only, no identifier.
 * `desk` (optional) is the place name of the one desk this phone buzzes for (card 26, R2-24-4): a
 * ward, ED, site or team, never a patient. It opens the words, so a person with two desks knows which.
 */
export function pushPayload(alerts, waiting, desk) {
  const forDesk = typeof desk === "string" && desk ? `For ${desk.slice(0, 80)}. ` : "";
  const count = alerts.length;
  const sites = [...new Set(alerts.map((alert) => alert?.site).filter((site) => typeof site === "string" && site))];
  const where = sites.length === 1 ? sites[0] : sites.length > 1 ? `${sites.length} sites` : "BedChart network";
  const kinds = new Set(alerts.map((alert) => alert?.kind));
  if (kinds.size === 1 && kinds.has("job")) {
    const endedJobs = alerts.filter((alert) => alert.ended === true).length;
    return {
      // Previously installed workers recognise this title and still open Transport jobs.
      // Workers with L17-3 use the count to identify cancellations or stops explicitly.
      title: `BedChart: ${count} new or changed transport ${count === 1 ? "job" : "jobs"}`,
      body: `${forDesk}${where}. Open Transport jobs to review. Synthetic demo data.`,
      url: OFFICER_PATH,
      tag: "ward-flow-jobs",
      ...(endedJobs > 0 && { endedJobs }),
    };
  }
  if (kinds.size === 1 && kinds.has("community"))
    return {
      title: `BedChart: ${count} ${count === 1 ? "update" : "updates"} for your team`,
      body: `${forDesk}A referral answered, or a client admitted or discharged. Open Referrals to review. Synthetic demo data.`,
      url: REFERRALS_PATH,
      tag: "ward-flow-team",
    };
  // D-329 item 3: a Pull now just sent. Count only; no patient or bed is named, only the desk it is for.
  if (kinds.size === 1 && kinds.has("pull-now"))
    return {
      title: count === 1 ? "BedChart: Pull now. A bed is needed." : `BedChart: ${count} Pull now requests`,
      body: `${forDesk}Open Alerts to answer. Synthetic demo data.`,
      url: ALERTS_PATH,
      tag: "ward-flow-act-now",
    };
  if (Number.isInteger(waiting) && waiting >= 1 && waiting <= 99999)
    return {
      title: `BedChart: ${waiting} act now ${waiting === 1 ? "item" : "items"} waiting`,
      body: `${forDesk}${where}. Open Alerts to review. Synthetic demo data.`,
      url: ALERTS_PATH,
      tag: "ward-flow-act-now",
    };
  return {
    title: `BedChart: ${count} new act now ${count === 1 ? "item" : "items"}`,
    body: `${forDesk}${where}. Open Alerts to review. Synthetic demo data.`,
    url: ALERTS_PATH,
    tag: "ward-flow-act-now",
  };
}

// Diagnostic values are protocol categories, never free text supplied by an exception.
// Keep reviewed SQLSTATEs explicit: a five-character user value is not automatically a code.
const SQLSTATE_CODES = new Set(
  (
    "08000 08001 08003 08004 08006 08007 08P01 " +
    "22001 22003 22007 22008 22012 22023 22P02 23000 23502 23503 23505 23514 " +
    "25006 25P02 28000 28P01 3D000 3F000 40001 40P01 " +
    "42501 42601 42703 42704 42804 42883 42P01 42P07 " +
    "53300 53400 54000 54001 54011 55000 55P03 57014 57P01 57P02 57P03 " +
    "58000 58030 58P01 58P02 P0001 XX000 XX001 XX002"
  ).split(" "),
);
const ERROR_NAMES = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "ReferenceError",
  "URIError",
  "EvalError",
  "AggregateError",
  "DatabaseError",
  "WebPushError",
  "AbortError",
  "TimeoutError",
]);
const ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ERR_INVALID_ARG_TYPE",
  "ERR_HTTP_HEADERS_SENT",
  "ERR_STREAM_PREMATURE_CLOSE",
  "ENGINE",
]);

/** Read an untrusted exception property once; accessors must not break failure reporting. */
function errorValue(error, key) {
  try {
    return error?.[key];
  } catch {
    return undefined;
  }
}

/**
 * Closed diagnostic fields shared by HTTP, push and store failures. PostgreSQL SQLSTATEs and
 * approved error categories retain the cause without logging messages, URLs, keys or payloads.
 * HTTP request IDs and each caller's fixed event name remain the correlation fields.
 */
export function errorFields(error) {
  const name = errorValue(error, "name");
  const code = errorValue(error, "code");
  return {
    errorName: ERROR_NAMES.has(name) ? name : "Error",
    ...(typeof code === "string" && (SQLSTATE_CODES.has(code) || ERROR_CODES.has(code)) ? { errorCode: code } : {}),
  };
}

/** The reason a send failed, as a short category: "status 429" or "Error ECONNRESET". */
function failureCategory(error, status) {
  if (status !== undefined) return `status ${status}`;
  const { errorName, errorCode } = errorFields(error);
  return errorCode ? `${errorName} ${errorCode}` : errorName;
}

/**
 * Sends one payload to one subscription. Resolves `{ outcome: "sent" }`, `{ outcome: "expired" }`
 * (the push service says the subscription is gone: 404 or 410) or
 * `{ outcome: "failed", category, retry }`. `retry` is true for a failure that may pass (408, 429,
 * 5xx, a network error or timeout) and false for any other refusal (such as 400, 403 or 413), which
 * would fail again. Never throws and never logs the endpoint.
 */
export function createPushSender(config, webpush) {
  const vapidDetails = { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey };
  return async (subscription, payload) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { vapidDetails, TTL: 3600, urgency: pushUrgency(payload), topic: pushTopic(payload), timeout: 5000 },
      );
      return { outcome: "sent" };
    } catch (error) {
      const value = errorValue(error, "statusCode");
      const status = Number.isInteger(value) && value >= 100 && value <= 599 ? value : undefined;
      if (status === 404 || status === 410) return { outcome: "expired" };
      const retry = !Number.isInteger(status) || status === 408 || status === 429 || status >= 500;
      return { outcome: "failed", category: failureCategory(error, status), retry };
    }
  };
}

/** The store's push dependency, or null when the feature is off. Loads web-push only when on. */
export async function createPush(config) {
  if (!config.push) return null;
  const { default: webpush } = await import("web-push");
  return {
    send: createPushSender(config.push, webpush),
    payload: pushPayload,
    // Read at each send, so a bootstrap coordinator past its end date hears nothing (H-0057).
    get coordinatorIds() {
      return bootstrapCoordinators(config);
    },
    maxPerAccount: MAX_SUBSCRIPTIONS_PER_ACCOUNT,
  };
}
