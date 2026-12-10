/** Script-free homepage acceptance. */
import assert from "node:assert/strict";
import { localContext } from "./acceptance-browser";
import type { Browser } from "playwright-core";
import { HOME } from "../src/lib/site";

export async function verifyStaticHome(browser: Browser, base: string) {
  const staticContext = await localContext(browser, base, { javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  await staticPage.goto(base);
  assert.equal(await staticPage.locator(".download-primary [data-device-label]").innerText(), "Choose your platform", "without device detection, never guess Mac");
  assert.equal(await staticPage.locator(".download-note").innerText(), "Mac, Linux & Windows (WSL 2) · iPhone beta on TestFlight");
  assert.equal(await staticPage.locator(".download-primary").getAttribute("href"), "https://docs.phux.sh/installation", "the no-JS fallback is a real install guide");
  assert.ok(await staticPage.getByRole("figure", { name: "Illustration of the same shell on two devices" }).isVisible(), "the shell illustration works without JavaScript");
  assert.equal((await staticPage.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim(), HOME.headline);
  assert.equal((await staticPage.locator(".hero-description").innerText()).trim(), HOME.lede);
  assert.equal(await staticPage.locator("main video, .reel, .client-details, .tour, #connection-details").count(), 0);
  assert.ok(await staticPage.getByRole("link", { name: "Set up Crew", exact: true }).isVisible(), "Crew setup works without JavaScript");
  await staticPage.locator(".install-options > summary").click();
  assert.ok(await staticPage.locator("#install-cli-copy mark").isVisible(), "the install command is server-rendered");
  assert.equal(await staticPage.locator("iframe").count(), 0, "no-JS never downloads the live app");
  await staticPage.locator(".try-link").click();
  assert.equal(new URL(staticPage.url()).hash, "#live-workspace");
  assert.equal(await staticPage.getByRole("link", { name: "Open hosted shell", exact: true }).getAttribute("href"), "/embed");
  assert.ok(await staticPage.getByText("Ready for a job.").isVisible(), "the agent pane is server rendered");
  assert.equal(await staticPage.getByRole("button", { name: "Run tests in agent pane", exact: true }).count(), 0, "no inert test-job button without JavaScript");
  await staticContext.close();
}
