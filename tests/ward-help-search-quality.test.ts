import { describe, expect, it } from "vitest";

import {
  askHelp,
  closestHowTos,
  correctedQuestionWords,
  correctWords,
  questionWords,
} from "@/components/ward-management/help/ward-help-howto";
import { HELP_SYNONYMS } from "@/components/ward-management/help/ward-help-synonyms";
import { allowedSlips, editDistance, nearestWord } from "@/components/ward-management/help/ward-help-typo";

/**
 * Help search quality (P9): synonyms, typo tolerance and closest topics, checked against a golden
 * set of questions people type, each with the how-to that must come first. Local and deterministic.
 */

const GOLDEN: readonly (readonly [question: string, top: string])[] = [
  ["how do I pull a bed", "pull-bed"],
  ["hold bed", "pull-bed"],
  ["reserve a bed", "pull-bed"],
  ["keep the bed", "pull-bed"],
  ["pul a bed", "pull-bed"],
  ["release pulled bed", "release-pulled-bed"],
  ["give back the bed", "release-pulled-bed"],
  ["approve referral", "decide-referral"],
  ["reject referral", "decide-referral"],
  ["refuse referral", "decide-referral"],
  ["decline refferal", "decide-referral"],
  ["book ambulance", "book-transport"],
  ["book an ambo", "book-transport"],
  ["order a taxi", "book-transport"],
  ["trasnport", "book-transport"],
  ["cancel ambulance", "cancel-transport"],
  ["log a phone call", "log-call"],
  ["they rang", "log-call"],
  ["telephone", "log-call"],
  ["new referral", "new-referral"],
  ["sign off handover", "sign-off-handover"],
  ["handoff", "sign-off-handover"],
  ["handovr", "sign-off-handover"],
  ["print handover", "print-handover"],
  ["census", "confirm-numbers"],
  ["dashboard", "bed-board"],
  ["telly", "tv"],
  ["television", "tv"],
  ["find a free bed", "find-bed"],
  ["empty bed", "find-bed"],
  ["vacant bed", "find-bed"],
  ["switch desk", "go-to-desk"],
  ["look up patient", "search-patient"],
  ["favorite ward", "pin-ward"],
  ["dark mode", "theme"],
  ["dakr mode", "theme"],
  // Typos in words the stemmer would shorten: mend the word first, then stem it.
  ["thme", "theme"],
  ["handove", "sign-off-handover"],
  ["compact rows", "density"],
  ["turn on notifications", "notifications"],
  ["mute sound", "buzz"],
  ["undo mistake", "undo"],
  ["revert", "undo"],
  ["crashed", "downtime"],
  ["tutorial", "tour"],
  ["graph", "statistics"],
  ["permissions", "give-access"],
  ["mha expiry", "mha-times"],
  ["tranport job pickup", "transport-job"],
  // Everyday ward words added 2 Nov 2026.
  ["secluded room", "record-seclusion"],
  ["repatriate patient", "plan-return-home"],
  ["pager", "find-on-call"],
  ["bleep the registrar", "find-on-call"],
];

describe("Help search golden set", () => {
  it("holds at least 40 questions, misspellings and synonyms included", () => {
    expect(GOLDEN.length).toBeGreaterThanOrEqual(40);
  });

  it.each(GOLDEN)("%s -> %s", (question, top) => {
    expect(askHelp(question, "coordinator")[0]?.howTo.id).toBe(top);
  });
});

/**
 * Desk jobs added 5 Nov 2026, asked from the desk that does them: the officer, executive, access
 * admin, bed manager, ward, community and ED. Misspellings and everyday words included.
 */
const DESK_GOLDEN: readonly (readonly [question: string, role: Parameters<typeof askHelp>[1], top: string])[] = [
  ["bed board", "ward", "bed-board"],
  ["arrived at the ward", "officer", "officer-arrived"],
  ["dropped off patient", "officer", "officer-arrived"],
  ["pressed wrong button", "officer", "officer-undo-step"],
  ["detour", "officer", "officer-divert"],
  ["divrt", "officer", "officer-divert"],
  ["redirected journey", "officer", "officer-divert"],
  ["cad numbr", "officer", "officer-cad"],
  ["paperwork", "officer", "officer-forms-pack"],
  ["upload form", "officer", "officer-forms-pack"],
  ["finished jobs", "officer", "officer-history"],
  ["end of shift summary", "officer", "officer-copy-handover"],
  ["occupancy", "executive", "executive-capacity"],
  ["how many beds free", "executive", "executive-capacity"],
  ["compare wards", "executive", "statistics-compare"],
  ["weekly report", "executive", "statistics-weekly"],
  ["approve access request", "admin", "answer-access-request"],
  ["new starter", "admin", "answer-access-request"],
  ["revoke role", "admin", "remove-role"],
  ["leaver", "admin", "remove-role"],
  ["who viewed a record", "admin", "access-log"],
  ["acess log", "admin", "access-log"],
  ["audit trail", "admin", "governance-review"],
  ["shut a bed", "bed_manager", "close-bed-or-ward"],
  ["close a ward", "bed_manager", "close-bed-or-ward"],
  ["site sign off", "bed_manager", "site-sign-off"],
  ["planed admission", "bed_manager", "planned-admission"],
  ["elective booking", "bed_manager", "planned-admission"],
  ["broadcast", "bed_manager", "send-bed-call"],
  ["seclusoin room out of service", "bed_manager", "seclusion-room-status"],
  ["respond to bed call", "ward", "answer-bed-call"],
  ["record contact", "community", "record-team-contact"],
  ["cto", "community", "record-cto"],
  ["take referral", "community", "take-referral"],
  ["log a call", "ed", "log-call-desk"],
  ["patient arrived in ed", "ed", "ed-mark-arrived"],
  ["medicaly cleared", "ed", "ed-medical-clearance"],
  ["record outcome", "ed", "ed-outcome"],
  ["left the department", "ed", "ed-left-department"],
  ["cmht referral", "ed", "ed-refer-community"],
  ["withdraw referral", "ed", "ed-withdraw-referral"],
];

describe("Help search golden set, by desk", () => {
  it("covers every desk with few jobs", () => {
    const roles = new Set(DESK_GOLDEN.map(([, role]) => role));
    for (const role of ["officer", "executive", "admin", "bed_manager", "community", "ed"] as const)
      expect(roles.has(role), role).toBe(true);
  });

  it.each(DESK_GOLDEN)("%s (%s) -> %s", (question, role, top) => {
    const first = askHelp(question, role)[0];
    expect(first?.howTo.id).toBe(top);
    expect(first?.forThisDesk).toBe(true);
  });
});

describe("synonyms", () => {
  it("is one data list with each word once, never mapped to itself", () => {
    const words = HELP_SYNONYMS.map(([word]) => word);
    expect(new Set(words).size).toBe(words.length);
    for (const [word, family] of HELP_SYNONYMS) expect(word).not.toBe(family);
  });

  it("reads a synonym as its family word", () => {
    expect(questionWords("ambulance")).toEqual(questionWords("transport"));
  });
});

describe("typo tolerance", () => {
  it("counts inserted, removed, changed and swapped letters", () => {
    expect(editDistance("handover", "handover")).toBe(0);
    expect(editDistance("handovr", "handover")).toBe(1);
    expect(editDistance("trasnport", "transport")).toBe(1);
    expect(editDistance("bead", "bed")).toBe(1);
    expect(editDistance("kitten", "sitting")).toBe(3);
  });

  it("allows no slip under 4 letters, 1 up to 6 and 2 beyond", () => {
    expect(allowedSlips("bed")).toBe(0);
    expect(allowedSlips("ward")).toBe(1);
    expect(allowedSlips("theme")).toBe(1);
    expect(allowedSlips("transport")).toBe(2);
  });

  it("keeps short and known words, and words too far from any", () => {
    const known = new Set(["transport", "theme"]);
    expect(nearestWord("bd", ["bed"], new Set(["bed"]))).toBe("bd");
    expect(nearestWord("theme", ["transport", "theme"], known)).toBe("theme");
    expect(nearestWord("zzzzzzzz", ["transport", "theme"], known)).toBe("zzzzzzzz");
    expect(nearestWord("tranpsort", ["transport", "theme"], known)).toBe("transport");
  });

  it("mends a typo before stemming, so a shortened stem does not lose its slips", () => {
    expect(askHelp("thme", "coordinator")[0]?.howTo.id).toBe("theme");
    expect(askHelp("handove", "coordinator").length).toBeGreaterThan(0);
    expect(correctedQuestionWords("thme")).toEqual(questionWords("theme"));
    expect(correctedQuestionWords("handove")).toEqual(questionWords("handover"));
  });

  it("gives the same words for the same question every time", () => {
    const once = correctWords(questionWords("handovr trasnport"));
    expect(correctWords(questionWords("handovr trasnport"))).toEqual(once);
  });
});

describe("closest topics", () => {
  it("offers up to 3 topics sharing a word when nothing answers", () => {
    const closest = closestHowTos("bed giraffe elephant", "coordinator");
    expect(closest.length).toBeGreaterThan(0);
    expect(closest.length).toBeLessThanOrEqual(3);
  });

  it("offers nothing when no word is shared", () => {
    expect(closestHowTos("giraffe elephant", "coordinator")).toEqual([]);
  });
});

/**
 * Shift-walk phrases (review items 24 to 27, 41, 6 Dec 2026): each must put the right how-to first
 * on the desk that asks it. A failure that names a missing id means that how-to has not landed yet.
 */
const WALK: readonly (readonly [question: string, role: Parameters<typeof askHelp>[1], top: string])[] = [
  ["full ward", "ed", "refer-full-ward"],
  ["ward is full", "ed", "refer-full-ward"],
  ["no bed", "ed", "refer-full-ward"],
  ["no beds", "ed", "refer-full-ward"],
  ["at capacity", "ed", "refer-full-ward"],
  ["waiting list", "ed", "refer-full-ward"],
  ["waitlist", "ed", "refer-full-ward"],
  ["sighted", "officer", "transport-order-sighted"],
  ["order sighted", "officer", "transport-order-sighted"],
  ["why not leaving", "ward", "record-hold-up"],
  ["leave", "ward", "patient-leave"],
  ["record leave", "ward", "patient-leave"],
  ["on leave", "coordinator", "patient-leave"],
  ["delay reason", "ward", "record-hold-up"],
  ["72 hours", "coordinator", "mha-times"],
  ["offline", "ward", "app-offline"],
  ["lost connection", "ward", "app-offline"],
  ["transfer from another hospital", "ward", "transfer-from-another-hospital"],
  ["ambulance late", "coordinator", "transport-late"],
  ["clinically ready", "ward", "clinically-ready"],
];

describe("Help search, shift-walk phrases", () => {
  it.each(WALK)("%s (%s) -> %s", (question, role, top) => {
    expect(askHelp(question, role)[0]?.howTo.id).toBe(top);
  });

  it("puts ask-more-wards next for a full ward", () => {
    expect(askHelp("full ward", "coordinator").map((match) => match.howTo.id)[1]).toBe("ask-more-wards");
  });

  it("finds the move, the other hospital and the ED outcome for transfer", () => {
    const ids = askHelp("transfer", "coordinator", 12).map((match) => match.howTo.id);
    for (const id of ["move-patient-bed", "transfer-from-another-hospital", "ed-outcome"])
      expect(ids, id).toContain(id);
  });

  it("no longer reads transfer as transport", () => {
    expect(questionWords("transfer")).not.toEqual(questionWords("transport"));
  });

  it("reads the everyday phrases as the words the how-tos use", () => {
    expect(questionWords("delay")).toEqual(questionWords("holdup"));
    expect(questionWords("lost connection")).toContain(questionWords("offline")[0]);
    expect(questionWords("72")).toEqual(questionWords("mha"));
  });
});

describe("typo mending leaves real Help words alone", () => {
  it("keeps a word Help's own index holds", async () => {
    const { findInHelp } = await import("@/components/ward-management/help/ward-help-find");
    const { GLOSSARY } = await import("@/components/ward-management/help/ward-help-content");
    const { helpWrittenWords } = await import("@/components/ward-management/help/ward-help-search-index");
    expect(helpWrittenWords(GLOSSARY).has("sighted")).toBe(true);
    const found = findInHelp("sighted", "officer", GLOSSARY);
    expect(found?.kind === "results" ? found.readAs : "unexpected").toBeUndefined();
  });
});

describe("limit is not read as the Mental Health Act", () => {
  it("does not put mha-times first for limit, or list it for pull time limit", () => {
    expect(askHelp("limit", "coordinator")[0]?.howTo.id).not.toBe("mha-times");
    expect(askHelp("pull time limit", "coordinator").map((match) => match.howTo.id)).not.toContain("mha-times");
  });
});

describe("a why question does not pick a weak question over a strong job", () => {
  it("opens the hold-up job for why not leaving", async () => {
    const { findInHelp } = await import("@/components/ward-management/help/ward-help-find");
    const { GLOSSARY } = await import("@/components/ward-management/help/ward-help-content");
    for (const role of ["ward", "coordinator"] as const) {
      const found = findInHelp("why not leaving", role, GLOSSARY);
      const best = found?.kind === "results" ? found.best : undefined;
      expect(best?.key).toBe("howto:record-hold-up");
    }
  });
});
