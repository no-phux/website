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
  await page.goto(`${base}/compare`);
  const hrefs = await sidebar.locator(".reader-nav-link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  assert.equal(hrefs[hrefs.indexOf("/compare") + 1], "/performance", "/performance follows the comparison");
  await page.goto(`${base}/config`);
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

  // A page with no outline still brings its link into the sidebar's view, and
  // promptly: the longest reference (hundreds of code blocks) must not block
  // the main thread while its copy buttons go in (that once took 15 seconds).
  await page.goto(`${base}/reference/cli`);
  await page.waitForFunction(() => {
    const link = document.querySelector('.reader-sidebar a[aria-current="page"]');
    const box = link?.getBoundingClientRect();
    const head = document.querySelector(".reader-sidebar-head")?.getBoundingClientRect();
    return box !== undefined && head !== undefined && box.top >= head.bottom && box.bottom <= innerHeight;
  }, null, { timeout: 5000 });
  // The reveal scrolls the links, never the brand and search above them.
  for (const control of [sidebar.locator(".reader-brand"), sidebar.locator(".reader-search-button")]) {
    const box = await control.boundingBox();
    assert.ok(box !== null && box.y >= 0 && box.y + box.height <= 800, "the sidebar's brand and search stay in view after the reveal");
  }
  // The drawer opens on the same deep link with Close still on screen (WCAG 2.4.11).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  const drawer = page.locator(".reader-drawer-panel");
  await page.waitForFunction(() => {
    const link = document.querySelector('.reader-drawer-panel a[aria-current="page"]')?.getBoundingClientRect();
    const head = document.querySelector(".reader-drawer-head")?.getBoundingClientRect();
    return link !== undefined && head !== undefined && link.top >= head.bottom && link.bottom <= innerHeight;
  });
  assert.ok((await drawer.evaluate((panel) => panel.scrollTop)) > 0, "the drawer scrolled to the deep page's link");
  const close = await drawer.getByRole("button", { name: "Close navigation" }).boundingBox();
  assert.ok(close !== null && close.y >= 0 && close.y + close.height <= 844, "the drawer's Close stays in view after the reveal");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });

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
