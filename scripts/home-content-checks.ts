import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { HOME } from "../src/lib/site";

/** Product copy and metadata must agree, including the script-free document. */
export async function verifyHomeContent(page: Page) {
  assert.equal((await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim(), HOME.headline);
  assert.equal((await page.locator(".hero-description").innerText()).trim(), HOME.lede);
  assert.equal(await page.getByRole("link", { name: "Set up Crew", exact: true }).getAttribute("href"), "https://docs.phux.sh/distros#included-distros");
  assert.equal(await page.getByRole("link", { name: "Try the demo", exact: true }).getAttribute("href"), "#live-workspace");
  assert.equal(await page.getByRole("heading", { name: "Your turn", exact: true }).count(), 1);
  assert.match(await page.locator(".workspace-note").innerText(), /starts a fresh shell/);
  assert.equal((await page.locator(".closing-platforms").innerText()).trim(), "All platforms ↗");
  assert.equal(await page.title(), HOME.title);
  assert.equal(HOME.title, "phux — a terminal multiplexer for AI coding agents");
  assert.match(HOME.title, /a terminal multiplexer for AI coding agents/);
  assert.equal(HOME.description, "A terminal multiplexer for AI coding agents. See which agent is working, idle, or waiting on you, and drive any terminal from code, on your own machines.");
  assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), HOME.title);
  assert.equal(await page.locator('meta[name="twitter:title"]').getAttribute("content"), HOME.title);
  assert.match(HOME.description, /terminal multiplexer/);
  assert.match(HOME.description, /AI coding agents/);
  assert.equal(await page.locator('meta[name="description"]').getAttribute("content"), HOME.description);
  assert.equal(await page.locator('meta[property="og:description"]').getAttribute("content"), HOME.description);
  assert.equal(await page.locator('meta[name="twitter:description"]').getAttribute("content"), HOME.description);
  assert.equal((await page.locator(".download-note").innerText()).trim(), "Phux Rune alpha · Apple silicon · macOS 14 or later · Apache-2.0 · No account");
  assert.equal(await page.locator(".cli-requirement").count(), 0);
}
