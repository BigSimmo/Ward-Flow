import { expect, test } from "playwright/test";

test("@mockup global alert title remains readable on small and large phones", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/bedchart/alerts", { waitUntil: "networkidle" });
  // Alerts redesign (Q153, 1 Nov 2026): the composer sends a directive from Tell areas something.
  // DA-046 (26 Dec 2026): on a phone Broadcast alert is in the More menu.
  await page.getByRole("button", { name: "More alert tools" }).click();
  await page.getByRole("menuitem", { name: "Broadcast alert" }).click();
  const composer = page.getByRole("dialog", { name: "New broadcast" });
  await composer.getByRole("radio", { name: /Tell desks something/u }).click();
  await composer.getByRole("button", { name: "HDU full", exact: true }).click();
  // n6 (30 Nov 2026): a Critical broadcast says in one line why it is Critical.
  await composer.getByRole("textbox", { name: "Why it is Critical" }).fill("Synthetic demo: HDU full");
  const authorisationLabel = /^I'm authorised to send this to/u;
  await composer.getByText(authorisationLabel).click();
  await expect(composer.getByRole("checkbox", { name: authorisationLabel })).toBeChecked();
  await composer.getByTestId("ward-alerts-broadcast-confirm").click();
  const strip = page.getByTestId("ward-broadcast-banner");
  await expect(strip).toBeVisible();
  await expect(composer).not.toBeVisible();
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const title = strip.locator("strong");
    await expect(title).toContainText("check discharges");
    await page.screenshot({ path: testInfo.outputPath(`alert-${width}.png`) });
    const geometry = await title.evaluate((element) => ({
      rendered: element.clientWidth,
      required: element.scrollWidth,
      clipped: getComputedStyle(element).overflow === "hidden",
    }));
    expect(geometry.clipped, `alert title must remain fully readable at ${width}px`).toBe(false);
    expect(geometry.required).toBeLessThanOrEqual(geometry.rendered + 1);
    await expect(strip).toContainText("Critical directive");
    await expect(strip).toContainText("0 of 36 acknowledged");
    const link = strip.getByRole("link");
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await strip.boundingBox())!.height).toBeLessThan(120);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
