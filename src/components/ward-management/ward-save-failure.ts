/**
 * Every save problem Ward Flow says on screen, in one shape: what happened, then what to do now
 * (docs/ward-flow/word-list.md, "Save problems"). Screens use these sentences rather than writing
 * their own, so the same problem reads the same everywhere. A refusal that carries the workflow's
 * own reason ("No allocatable bed on this ward.") says that reason instead: it already names what
 * to change. Kept short and built from shared phrases: this list ships on every phone page.
 */
/** [what happened, what to do now]. */
export type SaveProblem = readonly [happened: string, doNow: string];

const NOT_CONFIRMED = "Save is not confirmed.";
const RETRY =
  "Keep this page open and press Retry to confirm this change. Retry uses the same command, so it will not be saved twice.";
const CHECK = "Check the board, then try again.";
/** Not sent yet: definitely not saved. */
const unsent = (why: string, doNow = CHECK): SaveProblem => [`${why}, so this action was not saved.`, doNow];
/** Already sent: the server may have applied it, so never say "not saved". */
const sent = (why: string): SaveProblem => [
  `${why} while this action was being saved. It may have been applied.`,
  "Check the board before you make it again, so it is not recorded twice.",
];

export const SAVE_PROBLEMS = {
  /** The save has no answer, or was accepted on a board that has since been replaced. */
  notConfirmed: [NOT_CONFIRMED, "Check the board. If your change is not there, make it again."],
  /** A shared save lost its connection part way. The status bar's Retry resends the same command. */
  connectionLost: [NOT_CONFIRMED, RETRY],
  /** Offline: a save queued behind the lost one waits on this page and goes when the connection returns. */
  heldOffline: [
    "You're offline. This change is waiting on this page.",
    "It sends by itself when you are back online. Keep this page open.",
  ],
  /** The status bar's line for the same lost connection. */
  mayNotBeSaved: ["Your change may not have been saved.", RETRY],
  /** Another desk saved this record first (HTTP 409). */
  changedMeanwhile: [
    "This record changed while you were looking. Your action was not applied.",
    "Check the latest details, then try again.",
  ],
  /** The shared workspace is still loading, signed out or offline when the action was asked for. */
  notReady: unsent("The workspace is not connected", "Wait for it to reconnect, then try again."),
  /** A reset or new scenario replaced the board while this action waited its turn. */
  replaced: unsent("The workspace was replaced first"),
  /** The server asked this account to slow down (HTTP 429, audit M53). The save waits and goes again by itself. */
  busy: [
    "The server is busy. This change is waiting on this page.",
    "It sends by itself in a few seconds. Keep this page open.",
  ],
  /** The shared board is at its size limit (HTTP 413 workspace-full, audit M83). Sending it again cannot work. */
  boardFull: [
    "The shared board is full, so this change was not saved.",
    "Ask whoever runs the demonstration to reset the scenario before making more changes.",
  ],
  /** A refusal with no reason given. */
  refused: ["The action was not applied. Nothing was changed.", "Check the details you entered, then try again."],
  /** A demonstration control on a shared workspace that has them switched off. */
  demoControlsOff: [
    "Demo controls are switched off on the shared workspace. Nothing was changed.",
    "Ask whoever runs the demonstration to switch them on.",
  ],
  /** A return that saves two records, where only one is confirmed. */
  partlySaved: [
    "Part of this return was saved, but the other step is not confirmed.",
    "Check the board, then record only the missing step.",
  ],
  /** A return that saves two records, where the other one was refused or cancelled. */
  partlyRefused: [
    "Part of this return was saved, but the other step was not.",
    "Check the board, then record only the missing step.",
  ],
  /** The shared workspace cannot be reached, so changes are switched off. */
  connectionUnavailable: ["Connection unavailable, so changes are switched off.", "Press Retry, or check the network."],
  /** R10: the save could not write its reload record, so it was never sent. */
  recoveryNotRecorded: unsent("This browser could not keep a safe copy for reload"),
  /** A queued action dropped because an earlier one was refused or lost. */
  queuedCancelled: unsent("This queued action was cancelled"),
  /** A queued action dropped because the board could not be read back. */
  queuedNotRefreshed: unsent("The board could not be refreshed", "Press Retry to reload it, then try again."),
  /** The shared board could not be read back after a change. */
  notRefreshed: [
    "The shared board could not be refreshed. Your change may already be saved.",
    "Press Retry to reload the board, and check your change is there before making it again.",
  ],
  /** The working role changed after this action was sent. */
  roleChangedWhileSaving: sent("The working role changed"),
  /** The working role changed before this action was sent. */
  roleChanged: unsent("Your working role changed"),
  /** The server ended the working role this action was asked under. */
  roleEnded: unsent("Your working role ended", "Choose your role again, then check the board."),
  /** The session ended after this action was sent. */
  sessionEndedWhileSaving: sent("The session ended"),
  /** The session ended before this action was sent. */
  sessionEnded: unsent("The session ended", "Sign in again, then make the change."),
  /** The page closed its connection (sign-out, leaving shared mode) before this action ran. */
  connectionClosed: unsent("The connection closed"),
} as const satisfies Record<string, SaveProblem>;

export type SaveProblemKind = keyof typeof SAVE_PROBLEMS;

/** One problem as a single on-screen message: what happened, then what to do now. */
export const saveProblem = (kind: SaveProblemKind): string => SAVE_PROBLEMS[kind].join(" ");

/** The action was saved or refused, but the shared board could not be read back afterwards. */
export const boardNotRefreshed = (accepted: boolean): string =>
  `The action was ${accepted ? "accepted" : "not applied"}, but the shared board could not be refreshed. Press Retry to reload it before making more changes.`;

/**
 * Item 53 (18 Dec 2026): the one failed-save line a sheet shows (`SaveFailedLine`). Retry is
 * offered only where sending again reuses the same command, so it cannot be saved twice.
 */
export const COULD_NOT_SAVE = "Could not save. Press Retry to send it again.";
/** The same line where Retry is not safe: the person checks the record first. */
export const COULD_NOT_SAVE_CHECK = "Could not save. Check the record before trying again.";

/** Said most often: the fallback when a save has no definite answer. */
export const SAVE_NOT_CONFIRMED = saveProblem("notConfirmed");

/**
 * R15 (30 Nov 2026 audit): a save reply is the server's own unless a gateway answered for it. A 502, 503
 * or 504 that does not carry the server's own `error` text is a release or proxy hiccup, so the saves
 * behind it are held and resent, not cancelled.
 */
export function isServerOwnReply(status: number, body: unknown): boolean {
  if (status !== 502 && status !== 503 && status !== 504) return true;
  return !!body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string";
}

/** Sent on `window` when the server refuses a save. It carries nothing: no record, name or typed text. */
export const SAVE_REFUSED_EVENT = "ward-flow-save-refused";

export function reportSaveRefused(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SAVE_REFUSED_EVENT));
}
