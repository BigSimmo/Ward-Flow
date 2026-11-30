/**
 * Item 30 (30 Nov 2026 rulings, MECH-1): after any Undo fires, every other Undo tap is ignored for
 * half a second. When two Undo offers are stacked, the first tap removes its toast or row and the
 * next one moves up under the finger; without this, a quick second tap undid a different patient's
 * step. One lockout shared by every toast Undo and row Undo on the page, so it holds whichever
 * control moves into place. Time based rather than `event.detail`, because touch browsers do not
 * all report a double tap the same way.
 */
export const UNDO_TAP_LOCKOUT_MS = 500;

export function createUndoTapLockout(clock: () => number = () => Date.now()) {
  let lastAt: number | undefined;
  return {
    /** True when this Undo tap may act (and starts the lockout); false while a recent Undo holds it. */
    claim(): boolean {
      const now = clock();
      if (lastAt !== undefined && now >= lastAt && now - lastAt < UNDO_TAP_LOCKOUT_MS) return false;
      lastAt = now;
      return true;
    },
    reset(): void {
      lastAt = undefined;
    },
  };
}

const shared = createUndoTapLockout();

/** The page's one shared lockout: call at the top of an Undo control's click, and act only on true. */
export function claimUndoTap(): boolean {
  return shared.claim();
}

/** Test support: clears the shared lockout so one test's Undo cannot hold the next test's. */
export function resetUndoTapLockout(): void {
  shared.reset();
}
