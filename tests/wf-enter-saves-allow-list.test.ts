import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * D-480 item 150 (R2-46-04, 23 Dec 2026 audit): Enter saves only the plain sheets that opted in, and
 * never a legal time, seclusion, restraint or sign-off sheet. What Enter does in a sheet is tested in
 * wf-sheet-kit-friction.dom.test.tsx; this holds which real sheets have switched it on, so it reads
 * every source file. Before adding a sheet here, check it records nothing about a legal form,
 * seclusion, restraint or a sign-off.
 */
const MAY_SAVE_ON_ENTER = ["src/components/ward-management/ward/ward-intake-window-dialog.tsx"];

/** The kit itself, which defines the switch. */
const KIT = "src/components/wf/";

describe("sheets that save on Enter", () => {
  it("are only the ones listed", () => {
    const using = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((path) => join("src", path).replaceAll("\\", "/"))
      .filter((path) => /\.tsx?$/u.test(path) && !path.startsWith(KIT))
      .filter((path) =>
        /\benterSaves\b|SHEET_ENTER_SAVE_ATTRIBUTE|data-sheet-enter-save(?!="off")/u.test(readFileSync(path, "utf8")),
      )
      .sort();
    expect(using).toEqual(MAY_SAVE_ON_ENTER);
  });
});
