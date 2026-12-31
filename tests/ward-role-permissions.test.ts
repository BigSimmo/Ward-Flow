import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { communityScreenSource } from "./helpers/community-screen-sources";

import { EVENT_ROLE, type WardFlowEvent } from "../src/components/ward-management/ward-flow-events";
import type { WardFlowRole } from "../src/components/ward-management/ward-flow-roles";
import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import type { WardChromeRole } from "../src/components/ward-management/ward-chrome-role";
import {
  CROSS_ROLE_ALLOWED,
  canDispatch,
  dispatchPermission,
  rolesOnlyReason,
} from "../src/components/ward-management/ward-role-permissions";
import {
  buildPatientStatus,
  type PatientStatusContext,
} from "../src/components/ward-management/patients/patient-status-card";
import { edScreenSource } from "./helpers/ed-screen-source";

/**
 * Feature 11, actions limited by role. The route gives the role (`wardChromeRole`); `EVENT_ROLE`
 * says what that role may do; `CROSS_ROLE_ALLOWED` is the one explicit list of borrowed-role pairs
 * kept working until Josh rules on each.
 */
type EventType = WardFlowEvent["type"];
const EVENT_TYPES = Object.keys(EVENT_ROLE) as EventType[];
const ROUTE_ROLES: WardChromeRole[] = ["coordinator", "ward", "ed", "officer", "community", "bed_manager", "executive"];

describe("canDispatch", () => {
  it("is EVENT_ROLE exactly, apart from the listed cross-role pairs", () => {
    for (const role of ROUTE_ROLES) {
      for (const type of EVENT_TYPES) {
        const listed = CROSS_ROLE_ALLOWED.some((entry) => entry.routeRole === role && entry.event === type);
        expect(canDispatch(role, type), `${role} ${type}`).toBe(EVENT_ROLE[type].includes(role) || listed);
      }
    }
  });

  it("limits strictly: a role outside EVENT_ROLE and outside the list is refused with a short reason", () => {
    expect(dispatchPermission("officer", "SET_ARRIVAL_DETAILS")).toEqual({
      allowed: false,
      reason: "Coordinator, ED, ward or community team only",
    });
    expect(dispatchPermission("ward", "REFER_TO_UNITS")).toEqual({ allowed: false, reason: "Coordinator only" });
    expect(dispatchPermission("ed", "CONFIRM_CAPACITY")).toEqual({
      allowed: false,
      reason: "Ward, bed manager or coordinator only",
    });
    expect(dispatchPermission("coordinator", "REFER_TO_UNITS")).toEqual({ allowed: true });
  });

  it("lets the coordinator take every action apart from the demonstration controls (Josh, 10 Oct 2026)", () => {
    // Q75 (Josh, 31 Oct 2026): the coordinator may sign a site sign-off as cover but never undo one.
    // RR-21 (clinical sitting 26 Dec 2026): sighting a paper order belongs to whoever holds the paper.
    const NOT_THE_COORDINATORS = new Set<string>([
      "UNDO_SITE_HANDOVER_SIGN_OFF",
      "RECORD_ORDER_SIGHTED",
      // D-601 item 3 (Josh, 26 Dec 2026): only the ward says Entered or None for its own paper changes.
      "RECORD_OUTAGE_ENTRIES",
    ]);
    for (const type of EVENT_TYPES) {
      const expected = !EVENT_ROLE[type].includes("demo") && !NOT_THE_COORDINATORS.has(type);
      expect(EVENT_ROLE[type].includes("coordinator"), type).toBe(expected);
    }
  });

  it("never lets a route role take a demonstration-control event", () => {
    for (const role of ROUTE_ROLES) {
      expect(canDispatch(role, "ADVANCE_CLOCK")).toBe(false);
      expect(canDispatch(role, "RESET_SCENARIO")).toBe(false);
    }
  });
});

describe("CROSS_ROLE_ALLOWED", () => {
  it("lists only pairs EVENT_ROLE does not already permit, so a widening retires its entry", () => {
    for (const entry of CROSS_ROLE_ALLOWED) {
      expect(EVENT_ROLE[entry.event].includes(entry.routeRole), `${entry.routeRole} ${entry.event}`).toBe(false);
    }
  });

  it("has no duplicate pair, and every pair says why", () => {
    const keys = CROSS_ROLE_ALLOWED.map((entry) => `${entry.routeRole}:${entry.event}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of CROSS_ROLE_ALLOWED) expect(entry.reason.trim().length).toBeGreaterThan(10);
  });

  it("keeps today's cross-role flows working (coordinator brief, 9 Oct 2026)", () => {
    // Patient page (coordinator route), now through EVENT_ROLE itself.
    for (const type of [
      "ACCEPT_IN_PRINCIPLE",
      "BOOK_TRANSPORT",
      "HANDOVER_READY",
      "TRANSPORT_ACCEPTED",
      "TRANSPORT_EN_ROUTE",
      "PATIENT_COLLECTED",
      "PATIENT_ARRIVED",
      "END_LEAVE_BED",
      "RECORD_ABSENT_WITHOUT_LEAVE",
      "RECORD_ABSENCE_STEP",
      "RECORD_LEAVE_BED",
      "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT",
      "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT",
      "RECORD_STAY_DISCHARGE_BLOCKER",
      "CLEAR_STAY_DISCHARGE_BLOCKER",
      "RECORD_COMMUNITY_TREATMENT_ORDER",
      "END_COMMUNITY_TREATMENT_ORDER",
    ] as const) {
      expect(canDispatch("coordinator", type), type).toBe(true);
    }
    // Legal forms Mark received (coordinator route), ward Raise referral, New referral sheet.
    expect(canDispatch("coordinator", "RECORD_LEGAL_FORM_RECEIVED")).toBe(true);
    expect(canDispatch("ward", "RECEIVE_REFERRAL")).toBe(true);
    for (const role of ["coordinator", "ward", "ed", "community"] as const) {
      expect(canDispatch(role, "RECEIVE_REFERRAL"), role).toBe(true);
      expect(canDispatch(role, "ADD_PATIENT"), role).toBe(true);
    }
    // Role access plan decision 6 (Josh, 15 Oct 2026): the transport officer raises no referrals.
    expect(canDispatch("officer", "RECEIVE_REFERRAL")).toBe(false);
    expect(canDispatch("officer", "ADD_PATIENT")).toBe(false);
  });
});

describe("rolesOnlyReason", () => {
  it("names the permitted roles briefly and never the demonstration control", () => {
    expect(rolesOnlyReason(["coordinator"])).toBe("Coordinator only");
    expect(rolesOnlyReason(["ward", "coordinator"])).toBe("Ward or coordinator only");
    expect(rolesOnlyReason(["ed", "ward", "community"])).toBe("ED, ward or community team only");
    expect(rolesOnlyReason(["officer"])).toBe("Transport officer only");
    expect(rolesOnlyReason(["demo"])).toBe("Demonstration control only");
  });
});

describe("the reducer is still the gate", () => {
  it("refuses an event whose role EVENT_ROLE does not permit, and changes nothing else", () => {
    const state = seedWardFlowState();
    const movement = state.movements.find((m) => m.stage === "placement_requested") ?? state.movements[0];
    const next = wardFlowReducer(state, {
      type: "REFER_TO_UNITS",
      role: "ward",
      now: NOW_ANCHOR,
      movementId: movement.id,
      unitIds: [state.units[0].id],
    });
    expect(next.rejections).toHaveLength(state.rejections.length + 1);
    expect(next.rejections.at(-1)?.attempted).toBe("REFER_TO_UNITS");
    expect(next.movements).toEqual(state.movements);
  });
});

/**
 * Screens that render only on their own role's route. Every event they dispatch must be one that
 * route's role may take, so a new button cannot quietly borrow another role without either a
 * gate or an entry in `CROSS_ROLE_ALLOWED`.
 */
const ROLE_SCREENS: Record<string, WardChromeRole> = {
  "ward/ward-screen.tsx": "ward",
  "ward/ward-answer-view.tsx": "ward",
  "ward/ward-arrivals-corridor.tsx": "ward",
  "board/ward-board.tsx": "ward",
  "ed/ed-screen.tsx": "ed",
  "ed/ed-medical-placement-controls.tsx": "ed",
  "officer/officer-screen.tsx": "officer",
  "officer/officer-forms-pack.tsx": "officer",
  // The diversion raise moved from officer-job-detail.tsx into its save hook (audit remediation, Nov 2026).
  "officer/use-officer-diversion-save.ts": "officer",
  "community/community-screen.tsx": "community",
  "coordinator/shortlist-panel.tsx": "coordinator",
  "movements/movement-drawer.tsx": "coordinator",
  "movements/movement-workspace-cockpit.tsx": "coordinator",
  "movements/movement-workflow-actions.tsx": "coordinator",
  "alerts/alerts-screen.tsx": "coordinator",
  "capacity/capacity-screen.tsx": "coordinator",
  // Shared panel: this row checks its coordinator route; real-provider tests cover ward and bed manager.
  "capacity/planned-admissions-panel.tsx": "coordinator",
  "delays/delays-screen.tsx": "coordinator",
  "discharges/discharge-board.tsx": "coordinator",
  // Split from discharge-board.tsx (15 Oct 2026): the record dossier dispatches its own date change.
  "discharges/discharge-detail-panes.tsx": "coordinator",
  "out-of-area/out-of-area-board.tsx": "coordinator",
  "settings/settings-screen.tsx": "coordinator",
  "governance-registers.tsx": "coordinator",
  "patients/add-patient.tsx": "coordinator",
  "referrals/referral-match.tsx": "coordinator",
  // Split from referral-match.tsx (15 Oct 2026): the whole-referral withdrawal and the history correction.
  "referrals/use-referral-match-state.tsx": "coordinator",
  "referrals/referral-history-corrections.tsx": "coordinator",
  "patients/patient-now-screen.tsx": "coordinator",
  "patients/patient-transit-operations.tsx": "coordinator",
  "legal-forms/legal-forms-screen.tsx": "coordinator",
};

describe("role screens dispatch only what their route's role may take", () => {
  const root = join(__dirname, "../src/components/ward-management");
  for (const [file, role] of Object.entries(ROLE_SCREENS)) {
    it(`${file} (${role} route)`, () => {
      // The ED and community screens were split into sibling files on 15 Oct 2026 (fix list 2.5 and
      // 9.6). Each entry reads every file of its screen, so a dispatch added to any part of the
      // screen is still checked against that screen's role.
      const source =
        file === "ed/ed-screen.tsx"
          ? edScreenSource()
          : file === "community/community-screen.tsx"
            ? communityScreenSource(join(__dirname, ".."))
            : readFileSync(join(root, file), "utf8");
      // A raw `dispatch({ type, role, ... })`, or a named `raise("TYPE", ...)` from `useWardRaise(role)`.
      const types = [
        ...source.matchAll(/type: "([A-Z_]+)",?\s*role(?:\s*:|\s*,)/g),
        ...source.matchAll(/\braise\(\s*"([A-Z_]+)"/g),
      ].map((match) => match[1] as EventType);
      if (file === "capacity/planned-admissions-panel.tsx") {
        expect(source).toMatch(/const role = useRouteRole\(\)/);
        expect([...source.matchAll(/type: "[A-Z_]+",?\s*role:\s*"[a-z_]+"/g)]).toHaveLength(0);
      }
      // A screen raises as its own route's desk.
      for (const [, raisedAs] of source.matchAll(/useWardRaise\(\s*"([a-z_]+)"/g)) expect(raisedAs, file).toBe(role);
      expect(types.length, "no dispatch found; update this list if the screen moved").toBeGreaterThan(0);
      for (const type of new Set(types)) {
        expect(EVENT_TYPES).toContain(type);
        expect(canDispatch(role as WardFlowRole, type), `${file} dispatches ${type}`).toBe(true);
      }
    });
  }
});

describe("the movement cockpit embedded on a ward page", () => {
  it("gates every action a ward may not take", () => {
    // The patient page embeds the cockpit as ward. Other routes use the current route role.
    // Each raised type is a ward action or sits behind the live permission gate.
    const source = readFileSync(
      join(__dirname, "../src/components/ward-management/movements/movement-workspace-cockpit.tsx"),
      "utf8",
    );
    expect(source).toMatch(/const routeRole = useRouteRole\(\)/);
    expect(source).toMatch(/useWardRaise\(role === "ward" \? "ward" : routeRole\)/);
    expect(source).toMatch(/const lock = \(type: WardFlowEventType\): RoleGate => gate\(type\)/);
    const raised = new Set([...source.matchAll(/\braise\(\s*"([A-Z_]+)"/g)].map((match) => match[1] as EventType));
    const locked = new Set([...source.matchAll(/\block\(\s*"([A-Z_]+)"/g)].map((match) => match[1]));
    expect(raised.size).toBeGreaterThan(0);
    const ungated = [...raised].filter((type) => !canDispatch("ward", type) && !locked.has(type));
    expect(ungated, "wrap these in lock(...) or let the ward take them").toEqual([]);
  });
});

describe("Patient status card actions follow the route's role", () => {
  const base: PatientStatusContext = {
    hasBedHold: false,
    now: NOW_ANCHOR,
    dayZero: new Date(0),
    onOpenPlacement: () => {},
    onClearance: () => {},
    onBookTransport: () => {},
    onArrivalTime: () => {},
    onRecordReturn: () => {},
    onMarkAbsent: () => {},
    onAbsenceStep: () => {},
    onRecordCto: () => {},
    onEndCto: () => {},
    patient: seedWardFlowState().patients[0],
  };

  // PT1 round 2 (3 Nov 2026): Record CTO left the idle card for the band, so the card's role gating
  // is shown on the CTO card's Record ended action. The band's Record CTO uses the same route gate.
  const ctoBase: PatientStatusContext = {
    ...base,
    patient: {
      ...seedWardFlowState().patients[0],
      communityTreatmentOrder: { form: "5A", recordedAt: NOW_ANCHOR - 120, recordedBy: "Community" },
    },
  };

  it("shows an action as unavailable with its reason, never hidden", () => {
    const open = buildPatientStatus("cto", ctoBase).cells.find((cell) => cell.key === "cto")?.action;
    expect(open).toMatchObject({ kind: "button", label: "Record ended" });
    const limited = buildPatientStatus("cto", {
      ...ctoBase,
      roleLimit: (type) => (type === "END_COMMUNITY_TREATMENT_ORDER" ? "Community team only" : undefined),
    }).cells.find((cell) => cell.key === "cto")?.action;
    expect(limited).toEqual({ kind: "unavailable", label: "Record ended", reason: "Community team only" });
  });

  it("leaves Record CTO available on the coordinator route", () => {
    expect(dispatchPermission("coordinator", "RECORD_COMMUNITY_TREATMENT_ORDER").allowed).toBe(true);
    expect(buildPatientStatus("idle", base).cells.find((cell) => cell.key === "legal")).toBeUndefined();
  });
});
