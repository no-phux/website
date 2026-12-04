import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { HOME } from "../src/lib/site";

/** Product copy and metadata must agree, including the script-free document. */
export async function verifyHomeContent(page: Page) {
  assert.equal((await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim(), HOME.headline);
  assert.equal((await page.locator(".hero-description").innerText()).trim(), HOME.lede);
  assert.match(await page.locator(".product-fit").innerText(), /With Crew/);
  assert.match(await page.locator(".crew-requirements").innerText(), /source checkout.*native missions.*Python 3\.9/);
  assert.match(await page.locator("#machines-title + p").innerText(), /A server crash or machine reboot ends them/);
  const transcripts = (await page.locator(".control pre, .detail pre").allTextContents()).join("\n");
  assert.match(transcripts, /web: needs you \(1 agent waiting\)/, "phux ls output as the CLI prints it");
  assert.match(transcripts, /echo \$\?\s+2/, "phux run returns the command's exit code");
  assert.match(await page.locator(".control-copy").innerText(), /gives you exclusive input/);
  assert.equal(await page.locator('.product-fit a[href="https://docs.phux.sh/distros#included-distros"]').count(), 1);
  assert.equal(await page.getByRole("link", { name: "Try the demo", exact: true }).getAttribute("href"), "#live-workspace");
  assert.equal((await page.locator("#workspace-title").innerText()).trim(), "Take the controls.");
  assert.match(await page.locator(".workspace-note").innerText(), /starts a fresh session/);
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
