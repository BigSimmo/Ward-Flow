// Closing-the-loop features (24 Oct 2026, package E): "On-call directory last checked". Each entry
// says when it was last checked and by which desk, a factual note past the directory's threshold,
// and a check recorded now replaces the synthetic one. Contacts stay mocks.
import { describe, expect, it } from "vitest";

import { ownLineIds } from "@/components/ward-management/on-call/on-call-own-lines";
import { nowName } from "@/components/ward-management/on-call/on-call-parts";
import { searchContacts } from "@/components/ward-management/search/search-directory";
import {
  checkIsDue,
  lastCheckOf,
  lastCheckText,
  notCheckedNote,
  withRecordedChecks,
} from "@/components/ward-management/on-call/on-call-checks";
import {
  availability,
  buildOnCallDirectory,
  CHECK_DUE_DAYS,
  coverDaysAt,
  hoursText,
  isAnswering,
  windowText,
  type DirectoryEntry,
} from "@/components/ward-management/on-call/on-call-directory";
import { MINUTES_PER_DAY, perthMidnight, type Instant } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("on-call directory last checked", () => {
  const entries = buildOnCallDirectory();

  it("lists a consultant on call and a bed manager for every ward, by role and not yet checked (item 198)", () => {
    const wards = entries.filter((entry) => entry.kind === "nurseInCharge");
    expect(wards.length).toBeGreaterThan(0);
    for (const ward of wards) {
      const unitId = ward.id.replace(/-nic$/u, "");
      for (const [suffix, kind] of [
        ["wcon", "wardConsultant"],
        ["wbm", "wardBedManager"],
      ] as const) {
        const role = entries.find((entry) => entry.id === `${unitId}-${suffix}`);
        expect(role?.kind).toBe(kind);
        expect(role?.name).toBe(ward.name);
        expect(checkIsDue({ daysAgo: role!.checkedDaysAgo })).toBe(true);
        expect(role!.lines.every((line) => line.number === null || /^08 5550 \d{4}$/u.test(line.number))).toBe(true);
      }
    }
  });

  it("gives every seeded entry a desk and an age, and some entries are past the threshold in the demo", () => {
    expect(entries.every((entry) => entry.checkedBy && entry.checkedDaysAgo > 0)).toBe(true);
    const due = entries.filter((entry) => checkIsDue({ daysAgo: entry.checkedDaysAgo }));
    expect(due.length).toBeGreaterThan(0);
    const check = lastCheckOf(due[0]!, undefined, NOW_ANCHOR);
    expect(notCheckedNote(check)).toBe(`Not checked in over ${CHECK_DUE_DAYS} days`);
    expect(lastCheckText(check)).toMatch(/^Checked \d+ days ago by /);
  });

  it("records a check now with the desk, and the entry reads checked today with no note", () => {
    const entry = entries.find((candidate) => checkIsDue({ daysAgo: candidate.checkedDaysAgo }))!;
    const state = wardFlowReducer(seedWardFlowState(), {
      type: "RECORD_DIRECTORY_CHECK",
      role: "bed_manager",
      now: NOW_ANCHOR,
      entryId: entry.id,
    });
    expect(state.directoryChecks).toEqual([{ entryId: entry.id, at: NOW_ANCHOR, by: "bed_manager" }]);
    const updated = withRecordedChecks(entries, state.directoryChecks, NOW_ANCHOR);
    const after = updated.find((candidate) => candidate.id === entry.id)!;
    expect(after).toMatchObject({ checkedDaysAgo: 0, checkedBy: "bed_manager" });
    expect(lastCheckText(lastCheckOf(after, undefined, NOW_ANCHOR))).toBe("Checked today by Site bed manager");
    expect(notCheckedNote(lastCheckOf(after, undefined, NOW_ANCHOR))).toBeUndefined();
    // Order unchanged: the directory is never re-sorted by checks.
    expect(updated.map((candidate) => candidate.id)).toEqual(entries.map((candidate) => candidate.id));
    // A second check keeps one record per entry.
    const again = wardFlowReducer(state, {
      type: "RECORD_DIRECTORY_CHECK",
      role: "coordinator",
      now: NOW_ANCHOR + 5,
      entryId: entry.id,
    });
    expect(again.directoryChecks).toEqual([{ entryId: entry.id, at: NOW_ANCHOR + 5, by: "coordinator" }]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(again)))).toBe(true);
  });

  it("refuses an entry id that is not a short slug", () => {
    const state = wardFlowReducer(seedWardFlowState(), {
      type: "RECORD_DIRECTORY_CHECK",
      role: "coordinator",
      now: NOW_ANCHOR,
      entryId: "a name with spaces",
    });
    expect(state.directoryChecks ?? []).toEqual([]);
  });
});

describe("weekend and public holiday hours (R2-24-2, D-762)", () => {
  const entry = (lines: DirectoryEntry["lines"]) => ({ ...buildOnCallDirectory()[0]!, id: "t", lines });
  const office = entry([{ label: "Office", number: null, window: [480, 1020] }]);
  const rota = entry([
    { label: "Office", number: null, window: [480, 1020] },
    { label: "On-call phone", number: null, window: [1020, 480] },
  ]);
  const allDay = entry([{ label: "Switchboard", number: null, window: null }]);
  // Friday 22 January 2027; Australia Day is the Tuesday after.
  const dayZero = perthMidnight(2027, 0, 22);
  const on = (day: number) => coverDaysAt((day * MINUTES_PER_DAY) as Instant, dayZero);
  const [friday, saturday, sunday, monday, holiday] = [on(0), on(1), on(2), on(3), on(4)] as const;

  it("reads office hours as open on a working day and not confirmed on a weekend or holiday", () => {
    expect(availability(office, 600, on(5)).kind).toBe("on");
    expect(availability(office, 600, saturday)).toMatchObject({ kind: "unconfirmed", day: "weekend" });
    expect(availability(office, 600, holiday)).toMatchObject({ kind: "unconfirmed", day: "holiday" });
    // Out of hours too: nothing says the line is closed, or when it opens.
    expect(availability(office, 1200, saturday).kind).toBe("unconfirmed");
    expect(isAnswering(office, 600, saturday)).toBe(false);
    expect(hoursText([480, 1020], saturday)).toBe("Weekend hours not confirmed");
    expect(hoursText([480, 1020], holiday)).toBe("Holiday hours not confirmed");
    expect(hoursText([480, 1020], monday)).toBe(windowText([480, 1020]));
  });

  it("reaches a team's own lines and contact search too", () => {
    const listed = [
      { ...office, id: "wachs-bfc" },
      { ...allDay, id: "wachs-exec" },
    ];
    expect(ownLineIds("No such team", "wachs", listed, 600, on(5))[0]).toBe("wachs-bfc");
    expect(ownLineIds("No such team", "wachs", listed, 600, saturday)[0]).toBe("wachs-exec");
    // Overnight cover listed first, so it is the number to show once office hours are not known to hold.
    const both = entry([
      { label: "On-call phone", number: "08 5550 0001", window: [1020, 480] },
      { label: "Office", number: "08 5550 0002", window: [480, 1020] },
    ]);
    const found = (day: number) =>
      searchContacts(both.name, day * MINUTES_PER_DAY + 600, [both], true, dayZero)[0]?.number;
    expect(found(5)).toBe("08 5550 0002");
    expect(found(1)).toBe("08 5550 0001");
  });

  it("does not promise a Saturday opening on Friday evening, or lose Monday's on Monday morning", () => {
    expect(availability(office, 1200, friday)).toMatchObject({ kind: "unconfirmed", day: "weekend" });
    expect(availability(office, 420, monday)).toMatchObject({ kind: "off", opens: 480 });
    expect(availability(office, 1200, sunday).kind).toBe("unconfirmed");
  });

  it("keeps an overnight on-call line for its own hours and says nothing is confirmed by day", () => {
    expect(availability(rota, 1200, saturday)).toMatchObject({
      kind: "on",
      line: { label: "On-call phone" },
      then: null,
      thenNotConfirmed: "weekend",
    });
    expect(availability(rota, 600, saturday).kind).toBe("unconfirmed");
  });

  it("leaves a 24-hour line the same every day", () => {
    for (const days of [friday, saturday, holiday]) {
      expect(availability(allDay, 600, days)).toMatchObject({ kind: "on", allDay: true });
      expect(hoursText(null, days)).toBe("24 hours");
    }
  });
});

describe("country emergency departments (REG-185, D-760)", () => {
  it("adds no EPIC or liaison line for a country ED", () => {
    const names = buildOnCallDirectory()
      .filter((item) => item.lines.some((line) => /EPIC|Liaison phone/u.test(line.label)))
      .map((item) => `${item.name} ${item.place}`)
      .join(" ");
    expect(names).not.toMatch(/Albany|Bunbury|Broome|Geraldton/u);
  });
});

describe("REG-49: a desk named for its catchment team", () => {
  it("leads with the team phone of the service it is paired with", () => {
    const entries = buildOnCallDirectory();
    const ids = ownLineIds("Midland", "emhs", entries, 600, { today: null, tomorrow: null });
    expect(entries.find((entry) => entry.id === ids[0])?.name).toBe("Midland Community Mental Health Service");
  });
});

describe("NEW-27: who answers now", () => {
  it("keeps a proper name's capitals and lower-cases a role", () => {
    const named = (id: string) => nowName(buildOnCallDirectory().find((entry) => entry.id === id)!);
    expect(named("sw-mherl")).toBe("MHERL");
    expect(named("sw-rural")).toBe("Rurallink");
    expect(named("sw-ocp")).toBe("Office of the Chief Psychiatrist");
    expect(nowName({ id: "x-exec", kind: "executive", name: "Executive on call" })).toBe("executive on call");
  });
});
