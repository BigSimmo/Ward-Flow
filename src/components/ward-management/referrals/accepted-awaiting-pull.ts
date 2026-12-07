/**
 * The accepted-referral queries moved to the ward root (`ward-accepted-awaiting-pull.ts`, FLOW-1,
 * D-420) so other screens read them without a screen-to-screen import; re-exported here for the
 * referral screens and the shell, which already import this path.
 */
export * from "../ward-accepted-awaiting-pull";
