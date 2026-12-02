/** The landing's install dock: an Effect UI island of Fluid tabs (src/features/install/install-dock.ts). */
import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { verifyRuneDock } from "./home-platform-checks";

export const installTab = (page: Page, name: string) => page.locator("#install").getByRole("tab", { name, exact: true });

/** Copy, target switching, pinned layout and the iPhone beta request; `beta` records the posted request. */
export async function verifyInstallDock(page: Page, beta: { payload: Record<string, string> | null }) {
  const dockCopy = page.locator("#install").getByRole("button", { name: "Copy install command" });
  await dockCopy.click();
  // The copy runs as a Command; its announced outcome says when it landed.
  await page.locator("#install-cli-copy [role=status]").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "curl -fsSL https://phux.sh/install | sh");
  // The dock is Fluid's Tabs (Effect UI): click, focus and arrow keys pick a
  // target; Rune adds its downloads; Mobile swaps the command for the request.
  // Fluid's panels settle on the next render; wait for the count rather than sampling it.
  // Hidden panels keep their box (one grid cell, so a switch moves nothing) and are
  // visibility: hidden, so visibility counts.
  const visibleLines = async (expected: number) => {
    await page.waitForFunction(count => [...document.querySelectorAll("#install .install-line")].filter(node => node.checkVisibility({ visibilityProperty: true })).length === count, expected, { timeout: 2000 });
    return page.evaluate(() => [...document.querySelectorAll("#install .install-line")].filter(node => node.checkVisibility({ visibilityProperty: true })).length);
  };
  const request = page.locator("#install .install-request");
  const target = (name: string) => installTab(page, name);
  assert.deepEqual(await page.locator("#install [role=tab]").evaluateAll(tabs => tabs.map(tab => tab.getAttribute("aria-label"))), ["CLI", "Rune", "Mobile"], "three install targets");
  const download = page.locator("#install-download");
  await target("Rune").click();
  await download.waitFor();
  assert.ok(await download.isVisible(), "Rune leads with its downloads");
  await verifyRuneDock(page);
  await target("Mobile").click();
  assert.equal(await target("Mobile").getAttribute("aria-selected"), "true", "the clicked target is selected");
  assert.ok(await request.isVisible(), "Mobile asks for an address instead of printing a command");
  await request.waitFor();
  assert.equal(await visibleLines(0), 0, "the command line steps aside for the request form");
  assert.match(await page.locator("#install-note").innerText(), /TestFlight on iPhone/, "the note describes the mobile target");
  assert.doesNotMatch(await page.locator("#install-note").innerText(), /Google Play|Play Store|Android/i, "the mobile note does not offer Android testing");
  await target("Mobile").focus();
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => document.querySelector("#install-download")?.checkVisibility({ visibilityProperty: true }) ?? false);
  await request.waitFor({ state: "hidden", timeout: 2000 });
  assert.equal(await request.isHidden(), true, "a command target hides the request form");
  assert.equal(await visibleLines(1), 1, "a command target restores the command line");
  await page.locator("#install").getByRole("button", { name: "Copy the Rune install command" }).click();
  await page.locator("#install-rune-copy [role=status]").filter({ hasText: "Copied" }).waitFor({ state: "attached" });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "curl -fsSL https://phux.sh/install | sh -s -- --rune", "Rune keeps its installer on the copy control");
  // Regression: a content-sized dock widened with the command and slid the
  // targets out from under the pointer. A switch moves nothing: the whole dock
  // box and the targets stay put. Fluid's Tabs switch on click, focus or arrow
  // keys (hover only moves the highlight), so each target is clicked.
  const box = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
    });
  const dock = await box("#install");
  const cliTarget = await box('#install [role=tab][aria-label="CLI"]');
  for (const name of ["Rune", "Mobile", "CLI"]) {
    await target(name).click();
    await page.waitForFunction(selected => document.querySelector("#install")?.getAttribute("data-install-current") === selected, name.toLowerCase());
    assert.deepEqual(await box("#install"), dock, `the dock keeps its box on ${name}`);
    assert.deepEqual(await box('#install [role=tab][aria-label="CLI"]'), cliTarget, `targets stay pinned on ${name}`);
  }
  // The Mobile target carries the same TestFlight request /more posts.
  await target("Mobile").click();
  assert.ok(await request.getByRole("link", { name: "Open TestFlight" }).isVisible(), "native TestFlight is the first iOS choice");
  await request.locator("[data-email-invite] > summary").click();
  await request.locator("input[name=email]").fill("iphone@example.com");
  await request.locator("button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#beta-note")?.textContent?.includes("Invite sent") ?? false);
  assert.match(await page.locator("#beta-note").innerText(), /Invite sent/, "the hero reports the invite");
  assert.equal(beta.payload?.email, "iphone@example.com", "the hero request posts the address");
  assert.equal(beta.payload?.website, "", "the honeypot stays empty");
  assert.equal(beta.payload?.platform, "ios", "a computer is offered the iPhone beta first");
  assert.equal(await request.getByRole("button", { name: "Android instead" }).count(), 0, "the mobile target does not offer Google Play testing");
}
