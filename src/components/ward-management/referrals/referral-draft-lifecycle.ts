import { onWardSessionEnd, wardSessionEndKeepsDrafts } from "../ward-browser-data";
import {
  clearSessionDrafts,
  currentDraftKey,
  draftDeskOf,
  isDraftCoverChange,
  setDraftAccessContext,
} from "../ward-session-drafts";

/** The parts of a workspace answer that name its desk (R2-24-7). */
type DeskAnswer = { readonly actorId?: unknown; readonly workingAs?: unknown; readonly access?: unknown };

/** Shared tab owner only: sign-out/reset must not load the referral form or recovery validator. */
export const referralDraftMemory: {
  keptStorageKey: string | undefined;
  recoveryStorageKey: string | undefined;
  recoverySaved: boolean;
  kept: unknown;
  submissions: Map<string, unknown>;
  keptAtMs: number | null;
  sessionVersion: number;
  lastReferrer: unknown;
} = {
  keptStorageKey: undefined,
  recoveryStorageKey: undefined,
  recoverySaved: true,
  kept: null,
  submissions: new Map(),
  keptAtMs: null,
  sessionVersion: 0,
  lastReferrer: null,
};

/** Invalidate pending callbacks before an outgoing person's form unmounts. */
export function clearReferralDraftSession(): void {
  clearSessionDrafts();
  clearReferralDraftMemory();
}

/**
 * An unchanged server context preserves reload recovery and ordinary in-progress edits. Starting
 * cover keeps the referral in memory too (R2-24-7); a referral names no ward, so ending cover clears it.
 */
/** Ends a desk's drafts, except on a cover change (R2-24-7), whose forms the next context carries. */
export function endReferralDraftDesk(reply?: DeskAnswer): void {
  if (reply && isDraftCoverChange(draftDeskOf(reply.actorId, reply.workingAs, reply.access))) return;
  clearReferralDraftSession();
}

export function bindReferralDraftAccessContext(context: string, reply?: object): void {
  const answer: DeskAnswer | undefined = reply;
  const desk = answer && draftDeskOf(answer.actorId, answer.workingAs, answer.access);
  const outcome = setDraftAccessContext(context, desk);
  if (outcome !== "same" && outcome !== "kept") return clearReferralDraftMemory();
  // Cover moved the stored copy, so the memory copy follows it and keeps its chart attachments.
  const memory = referralDraftMemory;
  if (memory.keptStorageKey) memory.keptStorageKey = currentDraftKey(memory.keptStorageKey) ?? undefined;
  if (memory.recoveryStorageKey) memory.recoveryStorageKey = currentDraftKey(memory.recoveryStorageKey) ?? undefined;
}

/**
 * The in-memory referral draft only. A training world reset (feature 47) uses this, so the real
 * world's stored drafts and browser session stay; the scope change fences the old training drafts.
 */
export function clearReferralDraftMemory(): void {
  referralDraftMemory.sessionVersion += 1;
  referralDraftMemory.submissions.clear();
  referralDraftMemory.keptStorageKey = undefined;
  referralDraftMemory.recoveryStorageKey = undefined;
  referralDraftMemory.kept = null;
  referralDraftMemory.keptAtMs = null;
  referralDraftMemory.lastReferrer = null;
}

// The kept draft and last referrer belong to the account that typed them (Codex review on PR #487).
// D-338 item 5: an idle lock keeps the typed referral for the same account signing back in.
onWardSessionEnd(() => {
  if (!wardSessionEndKeepsDrafts()) clearReferralDraftSession();
});
