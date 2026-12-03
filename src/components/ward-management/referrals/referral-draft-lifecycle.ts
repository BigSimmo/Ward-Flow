import { onWardSessionEnd, wardSessionEndKeepsDrafts } from "../ward-browser-data";
import { clearSessionDrafts, setDraftAccessContext } from "../ward-session-drafts";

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

/** An unchanged server context preserves reload recovery and ordinary in-progress edits. */
export function bindReferralDraftAccessContext(context: string): void {
  if (setDraftAccessContext(context)) clearReferralDraftMemory();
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
// D-332 item 5: an idle lock keeps the typed referral for the same account signing back in.
onWardSessionEnd(() => {
  if (!wardSessionEndKeepsDrafts()) clearReferralDraftSession();
});
