/** Docs reader ergonomics against built assets (scripts/verify-docs.ts runs it). */
import assert from "node:assert/strict";
import type { Page } from "playwright-core";

/** Sidebar labels, /performance, the active link's reveal, search failure and ranking, and code-block tab stops. */
export async function verifyReaderErgonomics(page: Page, base: string) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/config`);
  const sidebar = page.locator(".reader-sidebar");
  const labels = await sidebar.locator(".reader-nav-link").allTextContents();
  const long = labels.filter((label) => label.trim().length > 32);
  assert.deepEqual(long, [], "every sidebar label fits the column (32 characters)");
  const hrefs = await sidebar.locator(".reader-nav-link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  assert.equal(hrefs[hrefs.indexOf("/compare") + 1], "/performance", "/performance follows the comparison");
  // Code blocks: only the ones that scroll are tab stops, and those are named.
  await page.locator(".docs-code-copy").first().waitFor();
  const blocks = await page.locator(".reader-prose pre").evaluateAll((pres) =>
    pres.map((pre) => ({ scrolls: pre.scrollWidth > pre.clientWidth, tab: (pre as HTMLElement).tabIndex, label: pre.getAttribute("aria-label") })),
  );
  for (const block of blocks) {
    assert.equal(block.tab, block.scrolls ? 0 : -1, "a code block is a tab stop only when it scrolls");
    if (block.scrolls) assert.ok(block.label, "a scrolling code block is named");
  }

  await page.goto(`${base}/performance`);
  assert.equal(await sidebar.locator('a[aria-current="page"]').getAttribute("href"), "/performance");

  // A page with no outline still brings its link into the sidebar's view.
  await page.goto(`${base}/reference/cli`);
  await page.waitForFunction(() => {
    const link = document.querySelector('.reader-sidebar a[aria-current="page"]');
    const box = link?.getBoundingClientRect();
    return box !== undefined && box.top >= 0 && box.bottom <= innerHeight;
  });

  // Search: a failed index load shows only its alert, and Try again returns to the field.
  await page.route("**/api/search.json*", (route) => route.fulfill({ status: 503, body: "unavailable" }));
  await page.goto(`${base}/config`);
  await page.locator('.reader[data-search-ready="true"]').waitFor();
  await page.keyboard.press("/");
  const input = page.getByRole("dialog").locator("input");
  await input.fill("hooks");
  await page.getByRole("alert").filter({ hasText: "Search could not load" }).waitFor();
  assert.equal(await page.getByText("No results found", { exact: true }).count(), 0, "a failed search does not also say No results");
  await page.unroute("**/api/search.json*");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.waitForFunction(() => document.activeElement?.id === "docs-search-input");
  await page.getByRole("option").first().waitFor();
  await input.fill("keybindings");
  await page.waitForFunction(() => document.querySelector('[role="option"]')?.textContent?.includes("Key bindings"));
  await page.keyboard.press("Escape");
}
