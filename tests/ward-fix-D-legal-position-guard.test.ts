import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { edExportLines, ED_EXPORT_HEADER } from "@/components/ward-management/ed/ed-export";
import { formExpiryLine } from "@/components/ward-management/ed/ed-screen-model";
import {
  currentLegalDueAt,
  currentLegalPosition,
  FORM_RECORDED_ENDED,
  formProgression,
  formProgressionPhrase,
  legalFormNowWords,
  NEXT_FORM_TO_RECORD,
} from "@/components/ward-management/legal-forms/legal-form-progression";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { legalStatusShort } from "@/components/ward-management/ward-legal-forms";
import type { Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { legalNowText } from "@/components/ward-management/ward-transport-checks";

/**
 * Package D, items 1 and 2 (1.1, A1 and D-170 item 1, Josh 13 Nov 2026).
 *
 * ONE current legal position. Every screen in 1.1 reads the form, its end and its typed expiry from
 * `currentLegalPosition` (or `legalFormNowWords` / `currentLegalDueAt`, which are built on it), so no
 * two screens can disagree about whether a form is still the authority. A1 settled the rule: a form
 * shows as recorded until a person records that it ended. The old inference that a form ended at the
 * examination, or at arrival, is gone.
 *
 * The source check copies the pattern of `ward-legal-as-typed-guard.test.ts`: code lines only, so a
 * comment may still explain the history.
 */

const WARD_DIR = "src/components/ward-management";

/** The 1.1 display surfaces. Each one must read the form through the shared position. */
const ROUTED_SCREENS = [
  "ed/ed-screen-desktop.tsx",
  "ed/ed-screen-row-facts.tsx",
  "ed/ed-screen-patient-dialog.tsx",
  "ed/ed-screen-phone.tsx",
  "ed/ed-screen-lists.tsx",
  "ed/ed-lists-desktop.tsx",
  "ed/ed-preview.tsx",
  "ed/ed-screen-person-sheet.tsx",
  "ed/ed-screen-derivations.ts",
  "ed/ed-screen-timeline.tsx",
  "ed/ed-screen-row-menu.tsx",
  "ed/ed-export.ts",
  "ward-transport-checks.ts",
  "search/patient-search.tsx",
  "search/search-filters.ts",
  "search/record-preview.tsx",
  "search/global-search-preview.tsx",
  "search/patient-census.ts",
  "ward/ward-wait-list.tsx",
  "ward/ward-arrivals-corridor.tsx",
  "alerts/alerts-checks.ts",
  "alerts/alert-detail.tsx",
  // ward-tasks-drawer.tsx left this list on 26 Dec 2026 (clinical sitting, Q18): it no longer reads a
  // movement, only the row's own typed end, which `buildActionInbox` takes from `currentLegalDueAt`.
  "statistics/executive-statistics-derivations.ts",
  "reports/downtime-pack.ts",
  "movements/movements-stage-row.tsx",
  "patients/patient-details-tab.tsx",
  "handover/handover-model.ts",
  "bed-meeting/tv-clinical-derivations.ts",
  // Audit H4 (14 Nov 2026): the readers the mechanics and clock audit found reading the stored form.
  "movements/movement-workspace-derivations.ts",
  "movements/movement-cockpit-readiness.ts",
  "movements/movement-workspace-cockpit.tsx",
  "movements/movement-drawer.tsx",
  "community/community-screen-helpers.ts",
  "referrals/ward-referral-drawer-model.ts",
  "referrals/accepted-ward-referral.ts",
  "patients/patient-transit-operations.tsx",
  "patients/patient-status-card.tsx",
  "ward-legal-time-as-typed.ts",
  "ed/ed-screen-board-row.tsx",
  "ed/ed-screen-row-forms.tsx",
  "ed/ed-screen-model.ts",
  "legal-forms/legal-forms-sheets.tsx",
  "legal-forms/legal-forms-next-step.ts",
  "ward-service-scope.ts",
  "ward/ward-screen-derivations.ts",
  "ward-act-now-items.ts",
  "ward-inbox-reducer.ts",
  "ward-stay-legal.ts",
  "ward-transport-paperwork.ts",
  "officer/officer-forms-pack.tsx",
] as const;

/**
 * Audit H4 (14 Nov 2026): the whole `src` tree is scanned. A file may read the stored form directly
 * only for a reason named here. Anything else reads it through the shared position, so an ended form
 * or a passed typed expiry cannot be shown as current by a screen nobody listed.
 */
const SRC_DIR = "src";
const ENGINE = "the record engine: it writes, checks or audits the stored form itself";
const EDITOR = "the Forms page editor: it shows and edits the stored record, ended forms included";
const NAMING = "names the form's code only, as history or beside the shared position, never its end or expiry";
const DIRECT_READ_ALLOWED: Record<string, string> = {
  "components/ward-management/ward-legal-form-progression.ts": "the shared position itself",
  "components/ward-management/ward-legal-form-ended.ts": "the shared ended words",
  "components/ward-management/ward-legal-clock.ts": ENGINE,
  "components/ward-management/ward-legal-order-rules.ts": ENGINE,
  "components/ward-management/ward-flow-record-legal-events.ts": ENGINE,
  "components/ward-management/ward-flow-record-events.ts": ENGINE,
  "components/ward-management/ward-flow-protected-record-events.ts": ENGINE,
  "components/ward-management/ward-audit.ts": "the audit trail records the value before a change",
  "components/ward-management/ward-sample-legal-status.ts": "synthetic seed data",
  "components/ward-management/legal-forms/legal-form-ledger.ts": ENGINE,
  "components/ward-management/legal-forms/legal-forms-panel.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-forms-add-time.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-form-card.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-form-rows.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-forms-screen.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-forms-phone-checklist.tsx": EDITOR,
  "components/ward-management/legal-forms/legal-forms-view.ts": EDITOR,
  "components/ward-management/patients/patient-documents-tab.tsx":
    "the documents list keeps each form's typed end as history",
  "components/ward-management/patients/patient-history-tab.tsx": NAMING,
  "components/ward-management/patients/patient-journey-timeline.tsx": NAMING,
  "components/ward-management/patients/patient-now-ward-recent.ts": NAMING,
  "components/ward-management/patients/patient-now-adapter.ts": NAMING,
  "components/ward-management/patients/patient-now-screen.tsx": NAMING,
  "components/ward-management/patients/patient-now-cards.tsx": NAMING,
  "components/ward-management/coordinator/shortlist-panel.tsx": NAMING,
  "components/ward-management/governance-site-gaps.tsx": NAMING,
  "components/ward-management/ward-admission-checklist.ts": NAMING,
  "components/ward-management/ward-priority.ts": NAMING,
  "components/ward-management/delays/delays-board-rows.tsx": NAMING,
  "components/ward-management/delays/delays-board-graphs.tsx": NAMING,
  "components/ward-management/delays/delays-board-model.ts": NAMING,
  "components/ward-management/delays/waiting-next-crossings.tsx": NAMING,
};
/** Mock-up copies reached only from the /mockups preview route, never from a live screen. */
const MOCKUP_DIR = "components/ward-redesign/";

/** Reading the stored form's code, typed end or recorded end straight off the record. */
const DIRECT_READ = /legalForm\??\.(?:code|dueAt|endedBy)\b/u;
/** Any of the shared readers, so a file in the list cannot pass by naming no form at all. */
const SHARED_READER = /\b(?:currentLegalPosition|legalFormNowWords|currentLegalDueAt|legalStatusShort|legalNowText)\b/u;

function codeLines(text: string): { line: number; code: string }[] {
  return text
    .split("\n")
    .map((code, index) => ({ line: index + 1, code }))
    .filter(({ code }) => !/^\s*(?:\/\/|\/?\*|\{\s*\/\*)/.test(code));
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function sourceFiles(): string[] {
  return walk(SRC_DIR).map((file) => relative(SRC_DIR, file).split(sep).join("/"));
}

describe("one current legal position: source", () => {
  it("still finds every listed screen, so a rename cannot empty this guard", () => {
    const missing = ROUTED_SCREENS.filter((file) => !existsSync(join(WARD_DIR, file)));
    expect(missing, "a listed screen moved: update this list in the same change").toEqual([]);
  });

  it("each listed screen reads the form through the shared position", () => {
    const notRouted = ROUTED_SCREENS.filter((file) => !SHARED_READER.test(readFileSync(join(WARD_DIR, file), "utf8")));
    expect(notRouted).toEqual([]);
  });

  it("no listed screen reads the stored form's code, typed end or recorded end directly", () => {
    const offenders = ROUTED_SCREENS.flatMap((file) =>
      codeLines(readFileSync(join(WARD_DIR, file), "utf8"))
        .filter(({ code }) => DIRECT_READ.test(code))
        .map(({ line, code }) => `${file}:${line}: ${code.trim()}`),
    );
    expect(offenders, "read it through currentLegalPosition (ward-legal-form-progression.ts)").toEqual([]);
  });

  it("no file in src reads the stored form directly outside the named allow-list (audit H4)", () => {
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(400);
    const offenders = files
      .filter((file) => !(file in DIRECT_READ_ALLOWED) && !file.startsWith(MOCKUP_DIR))
      .flatMap((file) =>
        codeLines(readFileSync(join(SRC_DIR, file), "utf8"))
          .filter(({ code }) => DIRECT_READ.test(code))
          .map(({ line, code }) => `${file}:${line}: ${code.trim()}`),
      );
    expect(offenders, "read it through currentLegalPosition, or name the reason in DIRECT_READ_ALLOWED").toEqual([]);
    const stale = Object.keys(DIRECT_READ_ALLOWED).filter((file) => !existsSync(join(SRC_DIR, file)));
    expect(stale, "an allowed file moved: update the allow-list in the same change").toEqual([]);
  });

  it("keeps the mock-up copies off live screens, so their direct reads never reach a desk (audit H4)", () => {
    const importsMockup = /from\s+["'][^"']*ward-redesign\//u;
    const offenders = sourceFiles()
      .filter((file) => !file.startsWith(MOCKUP_DIR) && !file.startsWith("app/mockups/"))
      .filter((file) =>
        codeLines(readFileSync(join(SRC_DIR, file), "utf8")).some(({ code }) => importsMockup.test(code)),
      );
    expect(offenders).toEqual([]);
  });

  it("no screen names a form number as the next form to record (item 2)", () => {
    const files = walk(WARD_DIR);
    expect(files.length).toBeGreaterThan(200);
    const offenders = files.flatMap((file) =>
      codeLines(readFileSync(file, "utf8"))
        .filter(({ code }) => /Form 6[ABC] to record|Record Form 6[ABC]|\bnextCode\b/u.test(code))
        .map(({ line, code }) => `${file}:${line}: ${code.trim()}`),
    );
    expect(offenders).toEqual([]);
  });
});

/** A Keira-like journey: Form 3B, examined with an inpatient order, nothing recorded as ended. */
function examined(overrides: Partial<Movement> = {}): Movement {
  const base = seedWardFlowState().movements.find((movement) => movement.id === "WF-003")!;
  return {
    ...base,
    legalForm: { code: "3B", kind: "detention", dueAt: NOW_ANCHOR + 120 },
    examination: { at: NOW_ANCHOR - 60, outcome: "inpatient_order" },
    ...overrides,
  };
}

describe("one current legal position: behaviour", () => {
  it("keeps Keira's seeded Form 3B in force after the examination, and prompts the next form without a number", () => {
    const keira = seedWardFlowState().movements.find((movement) => movement.id === "WF-003")!;
    expect(keira.legalForm?.code).toBe("3B");
    const position = currentLegalPosition(keira);
    expect(position.ended).toBe(false);
    expect(position.form?.code).toBe("3B");
    expect(position.formWords).toBe("Form 3B");
    expect(position.nextForm).toEqual({ formCode: "3B", when: "at the examination" });
    expect(formProgressionPhrase(position.nextForm!)).toBe("On Form 3B at the examination");
    expect(NEXT_FORM_TO_RECORD).toBe("Next form to record");
    expect(legalStatusShort(keira)).not.toMatch(/ended/iu);
  });

  it("shows the typed expiry until a person records the end, on every reader", () => {
    const live = examined();
    expect(currentLegalDueAt(live)).toBe(NOW_ANCHOR + 120);
    expect(currentLegalPosition(live).dueAt).toBe(NOW_ANCHOR + 120);
    expect(legalFormNowWords(live)).toBe("Form 3B");
    expect(legalNowText(live)).toBe(`${live.legalStatus}, Form 3B`);
    expect(formExpiryLine(live.legalForm!, NOW_ANCHOR)).not.toContain(FORM_RECORDED_ENDED);

    const ended = examined({
      legalForm: { code: "3B", kind: "detention", dueAt: NOW_ANCHOR + 120, endedBy: "revoked" },
    });
    const position = currentLegalPosition(ended);
    expect(position.ended).toBe(true);
    expect(position.dueAt).toBeUndefined();
    expect(position.nextForm).toBeUndefined();
    expect(formProgression(ended)).toBeUndefined();
    expect(currentLegalDueAt(ended)).toBeUndefined();
    expect(legalFormNowWords(ended)).toBe("Form 3B ended");
    expect(legalNowText(ended)).toBe(`${ended.legalStatus}, Form 3B ended`);
    expect(legalStatusShort(ended)).toMatch(/Form 3B ended/u);
    expect(formExpiryLine(ended.legalForm!, NOW_ANCHOR)).toBe(`${FORM_RECORDED_ENDED}.`);
  });

  it("never infers an end from an arrival either", () => {
    const arrived = examined({
      examination: undefined,
      closure: { outcome: "arrived", at: NOW_ANCHOR - 5, reason: "Arrived" },
    });
    expect(currentLegalPosition(arrived).ended).toBe(false);
    expect(currentLegalPosition(arrived).nextForm).toEqual({ formCode: "3B", when: "at arrival" });
    expect(currentLegalDueAt(arrived)).toBe(NOW_ANCHOR + 120);
  });

  it("writes the same position into the ED list download (1.6)", () => {
    const at = (instant: number) => `T${instant}`;
    const ctx = {
      department: "Synthetic ED",
      umrnOf: () => "UM000001",
      bayOf: () => "Bay 01",
      stageOf: () => "x",
      minutesOf: () => 0,
      at,
    };
    const formColumn = ED_EXPORT_HEADER.indexOf("Form");
    const endColumn = ED_EXPORT_HEADER.indexOf("Form end");
    expect(endColumn).toBe(formColumn + 1);
    const live = edExportLines([examined()], ctx)[1]!;
    expect(live[formColumn]).toBe("Form 3B");
    expect(live[endColumn]).toBe(`T${NOW_ANCHOR + 120}`);
    const ended = edExportLines(
      [examined({ legalForm: { code: "3B", kind: "detention", dueAt: NOW_ANCHOR + 120, endedBy: "form_3e" } })],
      ctx,
    )[1]!;
    expect(ended[formColumn]).toBe("Form 3B");
    expect(ended[endColumn]).toBe(FORM_RECORDED_ENDED);
  });
});
