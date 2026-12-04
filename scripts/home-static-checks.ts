/** Reduced-motion and script-free homepage acceptance. */
import assert from "node:assert/strict";
import { localContext } from "./acceptance-browser";
import type { Browser } from "playwright-core";
import { HOME } from "../src/lib/site";
import { declineAnalytics } from "./home-consent-checks";

export async function verifyStaticHome(browser: Browser, base: string) {
  const stillContext = await localContext(browser, base, { reducedMotion: "reduce" });
  const stillPage = await stillContext.newPage();
  await stillPage.goto(`${base}/?hero=classic`);
  await declineAnalytics(stillPage);
  await stillPage.locator("#connection-details > summary").click();
  await stillPage.locator(".tour").scrollIntoViewIfNeeded();
  await stillPage.locator(".tour[data-started]").waitFor();
  assert.equal(await stillPage.locator(".tour-play").count(), 0, "reduced motion does not autoplay");
  assert.equal(await stillPage.locator(".tour").getAttribute("data-playing"), "false");
  assert.ok(await stillPage.locator(".tour-summary").textContent(), "the illustration has a readable explanation");
  assert.match(await stillPage.locator(".tour-terminal").innerText(), /Finished/, "reduced motion shows the settled chapter");
  await stillContext.close();
  const staticContext = await localContext(browser, base, { javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  await staticPage.goto(base);
  assert.equal(await staticPage.locator(".download-primary [data-device-label]").innerText(), "Choose your platform", "without device detection, never guess Mac");
  assert.equal(await staticPage.locator(".download-note").innerText(), "Mac, Linux & Windows (WSL 2) · iPhone beta on TestFlight");
  assert.equal(await staticPage.locator(".download-primary").getAttribute("href"), "https://docs.phux.sh/installation", "the no-JS fallback is a real install guide");
  assert.ok(await staticPage.locator(".stage-window img").isVisible(), "the workspace capture is visible without JavaScript");
  assert.equal((await staticPage.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ").trim(), HOME.headline);
  assert.equal((await staticPage.locator(".hero-description").innerText()).trim(), HOME.lede);
  assert.equal(await staticPage.locator(".clip video[controls]").count(), 2, "both recordings have native playback controls");
  assert.equal(await staticPage.getByRole("link", { name: /Read the walkthrough: Handle an approval/ }).getAttribute("href"), "/demos/rune-release-review");
  assert.equal(await staticPage.locator(".console pre, .detail pre").count(), 2, "the transcripts do not require hydration");
  assert.ok(await staticPage.getByRole("link", { name: "Set up Crew", exact: true }).isVisible(), "Crew setup works without JavaScript");
  assert.match(await staticPage.locator(".product-fit").innerText(), /With Crew/);
  await staticPage.locator(".install-options > summary").click();
  assert.ok(await staticPage.locator("#install-cli-copy mark").isVisible(), "the install command is server-rendered");
  assert.equal(await staticPage.getByRole("slider").count(), 0, "no-JS does not offer an inert slider");
  assert.ok(await staticPage.locator(".client-tui").isVisible() && await staticPage.locator(".client-gui").isVisible(), "no-JS shows both static client previews");
  assert.equal(await staticPage.locator("iframe").count(), 0, "no-JS never downloads the live app");
  await staticPage.getByRole("link", { name: "Try the demo", exact: true }).click();
  assert.equal(new URL(staticPage.url()).hash, "#live-workspace");
  assert.equal(await staticPage.getByRole("link", { name: "Open full shell", exact: true }).getAttribute("href"), "/embed");
  await staticPage.locator("#connection-details > summary").click();
  assert.equal(await staticPage.getByRole("link", { name: "Open demo", exact: true }).getAttribute("href"), "/embed");
  assert.match(await staticPage.locator(".tour-terminal").innerText(), /Finished/, "no-JS tour shows a settled scene");
  assert.equal(await staticPage.locator(".tour-lines > span").first().evaluate((node) => getComputedStyle(node).opacity), "1", "static output stays fully readable");
  await staticContext.close();
}
