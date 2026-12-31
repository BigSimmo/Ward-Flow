/**
 * FR-14 (Josh, card 14): which desks have a referral open right now. Held in this process only (one
 * replica, as the request limits and idle clocks are): nothing is stored, logged or kept after the
 * desk closes it. A desk says it is still there about twice a minute and drops out after
 * OPEN_FOR_MS without a word. A restart forgets everyone until their next word.
 */
export const OPEN_FOR_MS = 75_000;
/** How long one check that the desk may see the referral stands before it is made again. */
const CHECKED_FOR_MS = 10 * 60_000;
const MAX_REFERRALS = 2_000;
const MAX_DESKS = 50;

export function createReferralPresence({ now = Date.now } = {}) {
  /** @type {Map<string, Map<string, { actorId: string, role: string, place: string, at: number, checkedAt: number }>>} */
  const open = new Map();
  const deskKey = (view) => `${view.actorId} ${view.membershipId ?? "bootstrap"}`;
  const placeOf = (view) => JSON.stringify(view.access.scope);

  return {
    /** True when this desk must be checked against the board before it is counted. */
    needsCheck(id, view) {
      const held = open.get(id)?.get(deskKey(view));
      return (
        !held ||
        held.role !== view.access.role ||
        held.place !== placeOf(view) ||
        now() - held.at > OPEN_FOR_MS ||
        now() - held.checkedAt > CHECKED_FOR_MS
      );
    },
    /**
     * Counts this desk as open on the referral, and answers with the roles of the other accounts
     * that have it open. FD-23: only a coordinator is told about every desk. Any other desk hears of
     * a coordinator or a desk at its own place, so it never learns which other places were asked.
     */
    seen(id, view, checked) {
      const at = now();
      for (const [referral, desks] of open) {
        for (const [key, desk] of desks) if (at - desk.at > OPEN_FOR_MS) desks.delete(key);
        if (desks.size === 0) open.delete(referral);
      }
      const desks = open.get(id) ?? new Map();
      const key = deskKey(view);
      const place = placeOf(view);
      const checkedAt = checked ? at : (desks.get(key)?.checkedAt ?? at);
      if (desks.has(key) || (desks.size < MAX_DESKS && (open.has(id) || open.size < MAX_REFERRALS))) {
        desks.set(key, { actorId: view.actorId, role: view.access.role, place, at, checkedAt });
        open.set(id, desks);
      }
      const roles = new Set();
      for (const desk of desks.values()) {
        if (desk.actorId === view.actorId) continue;
        if (view.access.role === "coordinator" || desk.role === "coordinator" || desk.place === place)
          roles.add(desk.role);
      }
      return [...roles].sort();
    },
  };
}
