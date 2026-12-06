/**
 * Help search synonyms (P9): each pair reads the word on the left as the word on the right, so a
 * question in everyday words finds the how-to written in the app's words. Built from the plain
 * words in docs word-list.md and the Help glossary. Data only: nothing here is shown on screen.
 * Wording rule D-81/D-85: "hold" and "keep" are what people type for pulling a bed, so they lead to
 * the pull answer; Help's own text still says "pull".
 */
export const HELP_SYNONYMS: readonly (readonly [word: string, family: string])[] = [
  ["reserve", "pull"],
  ["keep", "pull"],
  ["hold", "pull"],
  ["hand", "handover"],
  ["handoff", "handover"],
  ["ambulance", "transport"],
  ["ambo", "transport"],
  ["car", "transport"],
  ["taxi", "transport"],
  ["cab", "transport"],
  ["television", "tv"],
  ["telly", "tv"],
  ["approve", "accept"],
  ["reject", "decline"],
  ["refuse", "decline"],
  ["rang", "call"],
  ["ring", "call"],
  ["phoned", "call"],
  ["telephone", "call"],
  ["dark", "theme"],
  ["night", "theme"],
  ["colour", "theme"],
  ["color", "theme"],
  ["notify", "notification"],
  ["alarm", "alert"],
  ["sound", "buzz"],
  ["chime", "buzz"],
  ["mute", "buzz"],
  ["switch", "change"],
  ["swap", "change"],
  ["empty", "vacancy"],
  ["spare", "vacancy"],
  ["vacant", "vacancy"],
  ["favorite", "favourite"],
  ["revert", "undo"],
  ["crashed", "broken"],
  ["frozen", "broken"],
  ["chart", "statistics"],
  ["graph", "statistics"],
  ["dashboard", "board"],
  ["login", "access"],
  ["permissions", "access"],
  // As-you-type additions (2 Nov 2026): everyday ward words for existing Help words only.
  ["seclude", "seclusion"],
  ["obs", "observation"],
  ["nok", "carer"],
  ["abscond", "awol"],
  ["bleep", "oncall"],
  ["pager", "oncall"],
  ["repatriate", "repatriation"],
  // Desk jobs added 5 Nov 2026: everyday words for the officer, executive, admin, bed manager,
  // community and ED jobs.
  ["detour", "divert"],
  ["redirected", "divert"],
  ["dropoff", "arrived"],
  ["paperwork", "pack"],
  ["shut", "close"],
  ["closure", "close"],
  ["elective", "planned"],
  ["scheduled", "planned"],
  ["revoke", "end"],
  ["leaver", "end"],
  ["announce", "broadcast"],
  ["cmht", "community"],
  ["respond", "answer"],
  // Review items 24, 26 and 27 (6 Dec 2026). "transfer" is no longer "transport": it finds moving a
  // patient between beds, in from another hospital and the ED outcome. The family words below are
  // words the new how-tos carry in their keywords ("holdup" for "hold-up", "offline", "mha"), so keep
  // them there when those how-tos change. "full" and "no bed" need no synonym: the
  // refer-full-ward how-to holds those words itself. "waitlist" reads as "waiting" (the word list
  // keeps "waitlist" off screen).
  ["delay", "holdup"],
  ["72", "mha"],
  ["1a", "mha"],
  ["connection", "offline"],
  ["disconnected", "offline"],
  ["waitlist", "waiting"],
];
