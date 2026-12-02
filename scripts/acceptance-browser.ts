import type { Browser, BrowserContextOptions, Locator, Page } from "playwright-core";

/** Serve acceptance pages and fixtures locally; never wait on public assets. */
export async function localContext(browser: Browser, base: string, options?: BrowserContextOptions) {
  const context = await browser.newContext(options);
  const origin = new URL(base).origin;
  await context.route(url => url.origin !== origin, route => route.abort());
  return context;
}

/** Use the product's static mascot for cases that don't test 3D rendering. */
export function enableDataSaver() {
  const connection = (navigator as Navigator & { connection?: object }).connection;
  if (connection) Object.defineProperty(connection, "saveData", { value: true });
}

/** The screenshots are for human inspection; assertions don't consume them. */
export async function capture(target: Page | Locator, path: string, options?: { fullPage?: boolean }) {
  if (process.env.CI === "true" && process.env.PHUX_CAPTURE_SCREENSHOTS !== "1") return;
  await target.screenshot({ path, ...options });
}
