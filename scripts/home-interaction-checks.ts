/** Focused browser checks shared by the homepage acceptance entry point. */
import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { capture } from "./acceptance-browser";

export async function verifyHostedShell(page: Page, base: string, artifacts: string) {
  await page.goto(`${base}/embed`);
  if (await page.locator(".embed-frame").getAttribute("data-configured") !== "true") {
    await page.getByText("Live demo is not configured.", { exact: true }).waitFor();
    return;
  }
  await page.getByRole("heading", { name: "A Linux shell, right here." }).waitFor();
  await page.locator(".pterm-overlay").evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
  for (const name of ["Continue with GitHub", "Continue with Google", "Use instant edge shell"]) {
    const action = page.getByRole("button", { name, exact: true });
    assert.ok(await action.isVisible(), `${name}: preserved in the glass shell`);
    const height = (await action.boundingBox())!.height;
    assert.ok(height >= 44, `${name}: ${height}px touch target must be at least 44px`);
  }
  await page.getByText("Info", { exact: true }).click();
  assert.match(await page.locator(".pterm-info-body").innerText(), /Network.*blocked/s, "the inspector keeps the honest limits");
  await page.getByText("Info", { exact: true }).click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `standalone shell fits at ${width}px`);
    await capture(page, `${artifacts}/shell-${width}.png`);
  }
  await page.getByRole("button", { name: "Use instant edge shell", exact: true }).click();
  await page.getByRole("button", { name: "Return to controls", exact: true }).click();
  await page.getByRole("button", { name: "Use instant edge shell", exact: true }).waitFor();
  assert.equal(await page.locator(".pterm").getAttribute("data-status"), "unlock", "a failed edge attempt returns to the native sign-in and no-sign-in escape");
}

export async function verifyHomeAuthReturn(page: Page, base: string) {
  await page.goto(`${base}/?auth=error&auth_error=cancelled&hero=light`);
  await page.waitForURL(url => url.pathname === "/concepts/workspace" && !url.searchParams.has("auth"));
  await page.getByRole("dialog").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /Sign-in was cancelled/, "OAuth returns wake the lazy terminal and retain the error");
  assert.equal(await page.locator("[data-playground]").count(), 0, "the OAuth return opens the hosted tour rather than the playground");
  await page.getByRole("button", { name: "Close live terminal" }).click();
}
