/**
 * D-689: the Chief Psychiatrist's register always shows; a site's differing answer is flagged to the
 * access admin only, and changes no value and no placement. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteAuthorisationCard } from "@/components/ward-management/settings/site-authorisation-card";
import { authorisationDifferences, authorisationLabel } from "@/components/ward-management/ward-authorisation";
import { STANDARD_WARD_SITES } from "@/components/ward-management/ward-sites";

const units = STANDARD_WARD_SITES.flatMap((site) => site.units);
const ids = (answers: Record<string, boolean>) => authorisationDifferences(units, answers).map(({ unit }) => unit.id);

describe("a site's authorisation answer against the register (D-689)", () => {
  it("flags only an answer that differs from the register", () => {
    expect(ids({ "rph-adult-secure": true, "sjgs-adult-open": false, "gry-older-adult": false })).toEqual([]);
    expect(ids({ "rph-adult-secure": false })).toEqual(["rph-adult-secure"]);
    // The register does not list this one, or does not state it: a site's yes still differs.
    expect(ids({ "sjgs-adult-open": true, "gry-older-adult": true })).toEqual(["gry-older-adult", "sjgs-adult-open"]);
  });

  it("flags nothing until a site answers, whatever the sample flag says", () => {
    expect(authorisationDifferences(units)).toEqual([]);
    const { container } = render(<SiteAuthorisationCard units={units} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the site's answer beside the register, which the ward label keeps showing", () => {
    const unit = units.find((candidate) => candidate.id === "sjgs-adult-open")!;
    const before = authorisationLabel(unit);
    render(<SiteAuthorisationCard units={units} answers={{ "sjgs-adult-open": true }} />);
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "Site says authorised. BedChart shows the register: Not on the authorised register (7 Sept 2026).",
    );
    expect(authorisationLabel(unit)).toBe(before);
  });

  it("is on the access admin's card column only, limited to the admin's own place", () => {
    const source = readFileSync("src/components/ward-management/settings/access-settings.tsx", "utf8");
    expect(source.match(/<SiteAuthorisationCard/gu)).toHaveLength(1);
    expect(source).toMatch(/const siteFeatures = desk\.role === "admin";/u);
    expect(source).toMatch(/\{siteFeatures \? \([\s\S]{0,400}<SiteAuthorisationCard[\s\S]{0,250}scopeWithinScope\(/u);
  });

  it("both checklists name the file that holds the answer", () => {
    for (const path of [
      "docs/ward-flow/pilot/new-hospital-onboarding-checklist.md",
      "docs/ward-flow/pre-pilot-site-checklist.md",
    ])
      expect(readFileSync(path, "utf8")).toMatch(
        /SITE_AUTHORISATION_ANSWERS`\s+in\s+`src\/components\/ward-management\/ward-authorisation\.ts/u,
      );
  });
});
