import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page } from "playwright-core";

/**
 * Hold the reader island's entry: visible static content does not imply a
 * live reader. The search keys are heard from first paint
 * (src/features/docs/reader/reader-keys.ts), so a key pressed while the reader is
 * still loading opens search once it starts: exactly once, never lost and
 * never replayed twice.
 */
export async function verifyReaderHydration(page: Page, base: string, root: string) {
  const entry = (await readdir(resolve(root, "_astro"))).find((file) => /^DocsReader\.island\.[\w-]+\.js$/.test(file));
  assert.ok(entry, "the build has a reader island entry");
  const entryUrl = new URL(`/_astro/${entry}`, base).href;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(entryUrl, async (route) => {
    await held;
    await route.continue();
  });
  try {
    // Idle or the key, whichever comes first, asks for the entry.
    const requested = page.waitForRequest(entryUrl);
    await page.goto(`${base}/config`, { waitUntil: "domcontentloaded" });
    assert.ok(await page.locator("h1").isVisible(), "the static reader is already visible");
    await page.locator('.reader[data-search-ready="true"]').waitFor();
    assert.equal(
      await page.locator('[data-fluid-island="DocsReader"]').getAttribute("data-fluid-load"),
      "idle",
      "the reader waits for an idle browser or a request",
    );
    await page.keyboard.press("/");
    await requested;
    assert.equal(await page.getByRole("dialog").count(), 0, "no dialog before the reader runs");

    release();
    await page.getByRole("dialog").locator("input").waitFor();
    assert.equal(await page.getByRole("dialog").count(), 1, "the early key opened search once");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.keyboard.press("/");
    await page.getByRole("dialog").locator("input").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  } finally {
    release();
    await page.unroute(entryUrl);
  }
}
