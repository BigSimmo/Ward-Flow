/**
 * D-437 (MIND-10, Josh 13 Dec 2026): a routine "Accepted, bed not pulled" row uses the neutral tone;
 * red is kept for a row near or past its pull limit. No pull limit runs before a bed is pulled
 * (`Movement.pullExpiresAt` is written at the pull; P22, D-373), so no accepted row is near or past
 * one, and every accepted row is neutral. Home, Alerts and the phone rows all read this one tone.
 */
export const ACCEPTED_PULL_TONE = "neutral" as const;
