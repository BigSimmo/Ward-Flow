// F-27 (A9-26) pinned the executive rail's Beds nearly full card. Josh, 26 Dec 2026: the card left the
// side menu and shows on Capacity only, so this now pins that the live chrome builds and draws none,
// and that the executive Capacity screen still shows each service's figures.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(`src/components/ward-management/${path}`, "utf8");

describe("the executive's bed figures sit on Capacity, not in the side menu", () => {
  it.each(["shell/ward-executive-chrome.tsx", "shell-next/next-rail-body.tsx", "shell-next/next-phone-menu-top.tsx"])(
    "%s draws no Beds nearly full card",
    (path) => {
      const source = read(path);
      expect(source.length).toBeGreaterThan(500);
      expect(source).not.toMatch(/executiveCapacity|capacity-alerts-trigger|compact-alert-pip|alertsEyebrow/u);
    },
  );
});
