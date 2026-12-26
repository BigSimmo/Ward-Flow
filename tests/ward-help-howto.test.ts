import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { looksLikeHelpQuestion } from "@/components/ward-management/help/ward-help-events";
import { HOW_TOS, askHelp, closestHowTos, questionWords } from "@/components/ward-management/help/ward-help-howto";
import { fullTourSteps } from "@/components/ward-management/help/ward-tour-more-steps";
import type { TourDevice, TourRole, TourTarget } from "@/components/ward-management/help/ward-tour-steps";
import { CHROME_ROLE_LABELS } from "@/components/ward-management/ward-chrome-role";

/**
 * Ask help (Josh, 26 Oct 2026): a typed question finds the how-to answers, with no AI, and every
 * Show me step points at a control the source still carries.
 */

function sourceText(dir: string): string {
  return readdirSync(dir)
    .map((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourceText(path);
      // The Help files name the targets, so they cannot be the proof that a target exists.
      return /\.(tsx?|mts)$/.test(name) && !path.includes("/ward-management/help/") ? readFileSync(path, "utf8") : "";
    })
    .join("\n");
}

const SOURCE = sourceText(join(process.cwd(), "src"));
const SOURCE_LOWER = SOURCE.toLowerCase();
/** Scanning the whole source is the cost, so each distinct value is scanned once. */
const memo = <T extends (value: string) => boolean>(check: T) => {
  const seen = new Map<string, boolean>();
  return ((value: string) => {
    const known = seen.get(value);
    if (known !== undefined) return known;
    const result = check(value);
    seen.set(value, result);
    return result;
  }) as T;
};
const quoted = memo((value: string) => ['"', "'", "`"].some((quote) => SOURCE.includes(`${quote}${value}${quote}`)));
/** A value a source string starts with, such as a test id built as `name-${id}`. */
const startsAString = memo((value: string) => ['"', "'", "`"].some((quote) => SOURCE.includes(`${quote}${value}`)));
/**
 * A test id built from a template counts by a real template start: the whole text up to its last
 * dash, or an earlier dash when the rest ("ed-waits" in `agenda-${id}`) is itself a string in src.
 */
const templated = (value: string) =>
  [...value.matchAll(/-/g)].some((dash) => {
    const at = dash.index ?? 0;
    return (
      SOURCE.includes(`${value.slice(0, at + 1)}\${`) && (!value.includes("-", at + 1) || quoted(value.slice(at + 1)))
    );
  });

/** What a Show me or tour target names that no screen in src still carries. */
function deadTargets(targets: readonly TourTarget[]): string[] {
  const dead: string[] = [];
  for (const target of targets) {
    for (const [, attribute, prefix, value] of target.sel.matchAll(
      /\[(data-testid|data-setting|aria-label)(\^?)="([^"]+)"\]/g,
    )) {
      const found =
        attribute === "data-setting"
          ? SOURCE.includes(`setting="${value}"`) || SOURCE.includes(`setting: "${value}"`)
          : prefix
            ? // A start such as "ward-x-" is met by "ward-x-..." strings, "ward-x-${id}" or a prefix prop "ward-x".
              startsAString(value) ||
              SOURCE.includes(`${value}\${`) ||
              quoted(value.replace(/-$/, "")) ||
              templated(value.replace(/-$/, ""))
            : quoted(value) ||
              templated(value) ||
              (attribute === "aria-label" && SOURCE.includes(`${value}\${`)) ||
              // The kit's InfoTip names its button "About <about>".
              (attribute === "aria-label" &&
                value.startsWith("About ") &&
                SOURCE.includes(`about="${value.slice(6)}"`));
      if (!found) dead.push(`${attribute}${prefix}="${value}"`);
    }
    if (target.text && !SOURCE_LOWER.includes(target.text.toLowerCase())) dead.push(`text "${target.text}"`);
  }
  return dead;
}
const first = (query: string, role: Parameters<typeof askHelp>[1] = "coordinator") => askHelp(query, role)[0]?.howTo.id;

describe("how-to list", () => {
  it("has unique ids, known desks and a short answer each", () => {
    const desks = new Set([...Object.keys(CHROME_ROLE_LABELS), "admin"]);
    expect(new Set(HOW_TOS.map((howTo) => howTo.id)).size).toBe(HOW_TOS.length);
    for (const howTo of HOW_TOS) {
      if (howTo.desks !== "all") for (const desk of howTo.desks) expect(desks.has(desk), howTo.id).toBe(true);
      expect(howTo.answer.length, howTo.id).toBeLessThan(330);
    }
  });

  it("holds the desk jobs added on 5 Nov 2026, 25 or more beyond the 65 before", () => {
    expect(HOW_TOS.length).toBeGreaterThanOrEqual(90);
    // Every job but the three with nothing on screen to point at has Show me.
    expect(HOW_TOS.filter((howTo) => !howTo.showMe?.length).map((howTo) => howTo.id)).toHaveLength(3);
  });

  it("points every Show me step at a test id, label, setting or button the screens still carry", () => {
    const dead: string[] = [];
    for (const howTo of HOW_TOS) {
      for (const step of howTo.showMe ?? []) {
        const targets = step.target === undefined ? [] : Array.isArray(step.target) ? step.target : [step.target];
        for (const problem of deadTargets(targets as readonly TourTarget[])) dead.push(`${howTo.id}: ${problem}`);
      }
    }
    expect(dead).toEqual([]);
  });

  it("points every tour step at a test id, label, setting or button the screens still carry", () => {
    const facts = { place: "Ward A", placeName: "Ward A" };
    const dead = new Set<string>();
    for (const role of [...Object.keys(CHROME_ROLE_LABELS), "admin"] as TourRole[]) {
      for (const device of ["desk", "phone"] as TourDevice[]) {
        for (const step of fullTourSteps(role, device, facts)) {
          for (const problem of deadTargets(step.target ? [step.target] : [])) dead.add(`${step.id}: ${problem}`);
        }
      }
    }
    expect([...dead]).toEqual([]);
  });

  it("never describes ranking, suggesting or placing for a person", () => {
    const words = HOW_TOS.map((howTo) => `${howTo.title} ${howTo.answer} ${JSON.stringify(howTo.showMe ?? [])}`).join(
      " ",
    );
    expect(words).not.toMatch(/best (match|ward)|recommended ward|risk score|acuity score|auto(-| )?(place|release)/i);
    expect(words).not.toMatch(/released automatically|returns to the ward/i);
  });
});

describe("askHelp", () => {
  it("answers the way staff ask", () => {
    expect(first("how do I pull a bed?")).toBe("pull-bed");
    expect(first("reserve a bed")).toBe("pull-bed");
    expect(first("book an ambulance")).toBe("book-transport");
    expect(first("dark mode")).toBe("theme");
    expect(first("sign off handover")).toBe("sign-off-handover");
    expect(first("put it on the telly")).toBe("tv");
    expect(first("how do i confirm numbers", "ward")).toBe("confirm-numbers");
  });

  it("lists another desk's job after this desk's, and finds nothing for noise", () => {
    const forWard = askHelp("pull a bed", "ward");
    expect(forWard.find((match) => match.howTo.id === "pull-bed")?.forThisDesk).toBe(false);
    expect(askHelp("xyzzy plover", "coordinator")).toEqual([]);
    expect(askHelp("how do I", "coordinator")).toEqual([]);
  });

  it("never points a login at another desk's twin with the same title", () => {
    const desks = HOW_TOS.find((howTo) => howTo.id === "downtime-paper")?.desks;
    const paperOnly = Array.isArray(desks) ? desks[0] : undefined;
    expect(paperOnly).toBeDefined();
    if (!paperOnly) return;
    // "last" and "saved" are only in the Handover twin's answer, so its own twin must stand in.
    for (const matches of [
      askHelp("bedchart down", paperOnly),
      askHelp("last", paperOnly),
      askHelp("BedChart down last saved", paperOnly),
      closestHowTos("down", paperOnly, 50),
      closestHowTos("last", paperOnly, 50),
    ]) {
      const ids = matches.map((match) => match.howTo.id);
      expect(ids).toContain("downtime-paper");
      expect(ids).not.toContain("downtime");
    }
    expect(askHelp("bedchart down", "coordinator").map((match) => match.howTo.id)).toContain("downtime");
  });

  it("gives the same answers for the same words", () => {
    expect(askHelp("cancel transport", "coordinator")).toEqual(askHelp("cancel transport", "coordinator"));
    expect(questionWords("Pulling the beds")).toEqual(["pull", "bed"]);
  });
});

describe("header search hand-over", () => {
  it("treats a question as help and a name as a search", () => {
    expect(looksLikeHelpQuestion("how do I pull a bed")).toBe(true);
    expect(looksLikeHelpQuestion("Where is Settings")).toBe(true);
    expect(looksLikeHelpQuestion("Howard")).toBe(false);
    expect(looksLikeHelpQuestion("UM100001")).toBe(false);
    expect(looksLikeHelpQuestion("how")).toBe(false);
  });
});
