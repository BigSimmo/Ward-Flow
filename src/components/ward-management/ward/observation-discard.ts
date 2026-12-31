/**
 * MR-25 (clinical sitting 26 Dec 2026): a chosen observation level was dropped without a word when
 * the drawer closed before "Record level". The open form says here that it holds an unsaved choice,
 * and whatever is about to close it asks first. The form itself shows the question, so it also works
 * inside the ED record's native dialog, where a second dialog outside it could not be pressed.
 */
type Ask = (leave: () => void) => void;
const unsaved = new Set<Ask>();

/** Marks one form's choice as unsaved; the answer clears it. */
export function holdUnsavedObservation(ask: Ask): () => void {
  unsaved.add(ask);
  return () => {
    unsaved.delete(ask);
  };
}

/** Runs `leave` at once when nothing is unsaved (true), otherwise only after "Discard". */
export function askBeforeLosingObservation(leave: () => void): boolean {
  const [ask] = unsaved;
  if (!ask) {
    leave();
    return true;
  }
  ask(leave);
  return false;
}
