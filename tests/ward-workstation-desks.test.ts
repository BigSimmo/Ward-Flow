import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { COMMUNITY_TEAM_PAGES } from "../src/components/ward-management/community/community-derivations";
import { CHROME_ROLE_LABELS } from "../src/components/ward-management/ward-chrome-role";
import { edHomeSummaries } from "../src/components/ward-management/ed/ed-home-derivations";
import { hubEntries } from "../src/components/ward-management/hub/hub-derivations";
import { isOfficerJob } from "../src/components/ward-management/officer/officer-screen";
import {
  COORDINATOR_DESK_ID,
  currentDeskId,
  deskActions,
  deskRoleLabel,
  deskMatches,
  OFFICER_DESK_ID,
  workstationDesks,
} from "../src/components/ward-management/settings/workstation-desks";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import { allEmergencyDepartments, NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

import { wardSites } from "@/components/ward-management/ward-sites";
/**
 * Switch workstation, direction D (9 Oct 2026). The drawer lists desks derived from the Ward Hub
 * and ED home figures rather than a hard-coded list, and says what each role can do from
 * `EVENT_ROLE`. These pin those three sources so the drawer cannot drift back to a fixed list.
 */
const seed = seedWardFlowState();
const desks = workstationDesks({
  hub: hubEntries({
    units: seed.units,
    bedReleases: seed.bedReleases,
    now: NOW_ANCHOR,
    sites: wardSites,
    namedHolds: [],
  }),
  eds: edHomeSummaries(seed.movements, NOW_ANCHOR, 1440),
  movements: seed.movements,
});
const siteDesks = desks.sites.flatMap((site) => site.desks);

describe("workstation desks", () => {
  it("offers every ward and every emergency department, not a fixed few", () => {
    expect(siteDesks.filter((desk) => desk.role === "ward").map((desk) => desk.id)).toEqual(
      expect.arrayContaining(seed.units.map((unit) => unit.id)),
    );
    expect(siteDesks.filter((desk) => desk.role === "ward")).toHaveLength(seed.units.length);
    expect(siteDesks.filter((desk) => desk.role === "ed")).toHaveLength(allEmergencyDepartments().length);
    expect(desks.teams.length).toBeGreaterThan(5);
  });

  it("puts each hospital's ED before its wards", () => {
    for (const site of desks.sites) {
      const firstWard = site.desks.findIndex((desk) => desk.role === "ward");
      const ed = site.desks.findIndex((desk) => desk.role === "ed");
      if (ed >= 0 && firstWard >= 0) expect(ed).toBeLessThan(firstWard);
    }
  });

  it("counts the coordinator's waiting patients from the ED figures", () => {
    const eds = edHomeSummaries(seed.movements, NOW_ANCHOR, 1440);
    const coordinator = desks.statewide.find((desk) => desk.id === COORDINATOR_DESK_ID)!;
    expect(coordinator.waiting).toBe(eds.reduce((sum, ed) => sum + ed.waiting, 0));
    expect(coordinator.pastTarget).toBe(eds.reduce((sum, ed) => sum + ed.pastAccessTarget, 0));
  });

  it("counts transport jobs exactly as the officer screen does", () => {
    const officer = desks.statewide.find((desk) => desk.id === OFFICER_DESK_ID)!;
    expect(officer.activeJobs).toBe(seed.movements.filter(isOfficerJob).length);
  });

  it("finds a desk by hospital or role, and an empty search keeps everything", () => {
    const moodjar = siteDesks.find((desk) => desk.id === "arm-adult-open")!;
    expect(deskMatches(moodjar, "armadale")).toBe(true);
    expect(deskMatches(moodjar, "nurse in charge")).toBe(true);
    expect(deskMatches(moodjar, "fremantle")).toBe(false);
    expect(deskMatches(moodjar, "  ")).toBe(true);
  });
});

describe("current desk is the route", () => {
  it.each([
    ["/bedchart", COORDINATOR_DESK_ID],
    ["/bedchart/settings", COORDINATOR_DESK_ID],
    ["/bedchart/ward/arm-adult-open", "arm-adult-open"],
    ["/bedchart/ed/rph-ed", "rph-ed"],
    ["/bedchart/transport/officer", OFFICER_DESK_ID],
    ["/bedchart/community/midland-adult-cmht", "midland-adult-cmht"],
    ["/bedchart/community", null],
  ])("%s", (pathname, expected) => {
    expect(currentDeskId(pathname)).toBe(expected);
  });
});

describe("what a desk can do comes from EVENT_ROLE", () => {
  it("a ward can accept but cannot refer to other wards", () => {
    const ward = deskActions("ward");
    expect(ward.can).toContain("Accept for the ward");
    expect(ward.can).not.toContain("Refer to wards");
    expect(ward.cannot).toContainEqual({ label: "Refer to wards", by: "Bed coordinator" });
  });

  it("the coordinator refers and books transport, since it may take every action (Josh, 10 Oct 2026)", () => {
    const coordinator = deskActions("coordinator");
    expect(coordinator.can).toContain("Refer to wards");
    expect(coordinator.can).toContain("Book transport");
  });

  it("an ED can record medical clearance", () => {
    expect(deskActions("ed").can).toContain("Record medical clearance");
  });
});

describe("one role label map (shell-3)", () => {
  it("names every desk role exactly as the Menu and rail do", () => {
    for (const role of ["coordinator", "ward", "ed", "community", "officer"] as const) {
      expect(deskRoleLabel(role)).toBe(CHROME_ROLE_LABELS[role]);
    }
  });
});

describe("switcher words stay neutral (shell-13)", () => {
  it("colours no text red; the danger glyph alone carries the tone", () => {
    const source = readFileSync("src/components/ward-management/settings/operator-switcher-modal.tsx", "utf8");
    const css = readFileSync("src/components/ward-management/settings/workstation-switcher.module.css", "utf8");
    expect(source).not.toContain("styles.danger");
    expect(css).not.toMatch(/color:\s*var\(--wf-danger-ink\)/u);
    expect(source).toContain('<StatusGlyph tone="danger" />');
  });
});

describe("one desk for a service the owner ruled is one (Q202)", () => {
  it("shows Armadale's Mead Centre once, under its first spelling", () => {
    const names = desks.teams.map((desk) => desk.name);
    expect(names).toContain("Mead Centre (Armadale)");
    for (const spelling of ["Armadale (Mead Centre)", "Armadale (Mead)", "Meade Centre (Armadale)"]) {
      expect(names).not.toContain(spelling);
    }
    expect(names).toContain("Mead Centre (Kelmscott)");
  });

  it("keeps a desk signed in as another spelling on its own name, and finds the kept desk by any spelling", () => {
    const own = workstationDesks({
      hub: hubEntries({
        units: seed.units,
        bedReleases: seed.bedReleases,
        now: NOW_ANCHOR,
        sites: wardSites,
        namedHolds: [],
      }),
      eds: edHomeSummaries(seed.movements, NOW_ANCHOR, 1440),
      movements: seed.movements,
      ownTeam: "Armadale (Mead)",
    });
    const names = own.teams.map((desk) => desk.name);
    expect(names).toContain("Armadale (Mead)");
    expect(names).not.toContain("Mead Centre (Armadale)");
    const kept = desks.teams.find((desk) => desk.name === "Mead Centre (Armadale)")!;
    expect(deskMatches(kept, "Meade Centre")).toBe(true);
  });
  it("counts teams from Community's own team pages, so Go to a desk and Community agree (Q260)", () => {
    const teams = desks.teams.reduce((sum, desk) => sum + (desk.teamPages ?? 1), 0);
    expect(teams).toBe(COMMUNITY_TEAM_PAGES.length);
    expect(desks.teams.length).toBeLessThan(teams);
    expect(desks.teams.find((desk) => desk.name === "Mead Centre (Armadale)")?.teamPages).toBe(4);
  });
});

describe("community teams by name (REG-213, D-761)", () => {
  it("lists teams in name order and keeps near-identical spellings as separate desks", () => {
    const names = desks.teams.map((desk) => desk.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-AU")));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(["Mead Centre (Armadale)", "Mead Centre (Kelmscott)"]));
    expect(names).toEqual(expect.arrayContaining(["Albany", "Lower Great Southern"]));
  });
});
