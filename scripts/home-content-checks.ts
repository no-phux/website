import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { HOME } from "../src/lib/site";

/** Product copy and metadata must agree, including the script-free document. */
export async function verifyHomeContent(page: Page) {
  assert.equal((await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim(), HOME.headline);
  assert.equal((await page.locator(".hero-description").innerText()).trim(), HOME.lede);
  assert.equal(await page.getByRole("link", { name: "Set up Crew", exact: true }).getAttribute("href"), "https://docs.phux.sh/distros#included-distros");
  assert.equal(await page.locator(".try-link").getAttribute("href"), "https://docs.phux.sh/getting-started");
  assert.equal(await page.locator("#live-workspace").count(), 1);
  assert.equal(await page.locator('link[href="/playground.json"]').count(), 1);
  assert.equal((await page.locator(".closing-platforms").innerText()).trim(), "All platforms ↗");
  assert.equal(await page.title(), HOME.title);
  assert.equal(HOME.title, "phux — terminal multiplexer");
  assert.match(HOME.description, /No phux account/);
  await page.locator(".clients summary").click();
  await page.getByRole("button", { name: "Rune desktop", exact: true }).click();
  assert.equal(await page.locator(".comparison-range").inputValue(), "100");
  await page.getByRole("button", { name: "TUI", exact: true }).click();
  assert.equal(await page.locator(".comparison-range").inputValue(), "0");
  await page.locator(".clients summary").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await page.locator(".pillars").getByRole("link", { name: /Remote machines/ }).getAttribute("href"), "https://docs.phux.sh/remote");
  assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), HOME.title);
  assert.equal(await page.locator('meta[name="twitter:title"]').getAttribute("content"), HOME.title);
  assert.match(HOME.description, /terminal multiplexer/);
  assert.match(HOME.description, /SSH or Tailscale/);
  assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), HOME.description);
  assert.equal(await page.locator('meta[property="og:description"]').getAttribute("content"), HOME.description);
  assert.equal(await page.locator('meta[name="twitter:description"]').getAttribute("content"), HOME.description);
  assert.equal((await page.locator(".download-note").innerText()).trim(), "Phux Rune alpha · Apple silicon · macOS 14 or later · Apache-2.0 · No account");
  assert.equal(await page.locator(".cli-requirement").count(), 0);
}
