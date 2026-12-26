import type { Locator, Page } from "playwright/test";

/**
 * REG-197 (26 Dec 2026): a phone has one Menu button on screen. It is the bottom bar's where that bar
 * holds Menu (the bed coordinator's), else the header's.
 */
export function phoneMenuButton(page: Page): Locator {
  return page
    .locator('[data-testid="ward-bar-phone-menu"], [data-testid="ward-phone-dock-menu"]')
    .filter({ visible: true });
}
