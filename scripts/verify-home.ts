#!/usr/bin/env bun
/** Homepage acceptance against built assets; never uses a production server. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, type Page } from "playwright-core";
import { verifyStaticHome } from "./home-static-checks";
import { declineAnalytics } from "./home-consent-checks";
import { verifyHomeContent } from "./home-content-checks";
import { verifyDeviceInstalls, verifyLinuxRune } from "./home-platform-checks";
import { installTab, verifyInstallDock } from "./home-dock-checks";
import { platformVisitors } from "./home-platform-fixtures";
import { homeServer } from "./home-server";
import { capture, localContext } from "./acceptance-browser";
import { verifyEmailFallback } from "./home-email-fallback-checks";
import { verifyHomeAuthReturn, verifyHostedShell } from "./home-interaction-checks";
import { verifyPlayground } from "./home-playground-checks";

const root = resolve(import.meta.dir, "../dist");
const artifacts = resolve(import.meta.dir, "../.home-check");
const server = homeServer(root);
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
try {
  await mkdir(artifacts, { recursive: true });
  const cover = await localContext(browser, base, { reducedMotion: "reduce" });
  const landing = await cover.newPage();
  await landing.goto(base);
  await landing.locator("[data-consent-open]").click();
  await declineAnalytics(landing);
  await landing.evaluate(() => window.scrollTo(0, 0));
  if (await landing.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))) {
    const world = landing.locator(".world");
    await world.waitFor();
    assert.equal(await landing.locator(".hold").getAttribute("aria-label"), "Play");
    const single = await world.screenshot();
    await landing.getByRole("button", { name: "Split pane" }).press("Enter");
    assert.equal(await world.getAttribute("data-panes"), "2");
    assert.ok(!single.equals(await world.screenshot()));
    await landing.getByRole("button", { name: "Close second pane" }).click();
    assert.equal(await world.getAttribute("data-panes"), "1");
    await landing.getByRole("button", { name: "Play", exact: true }).click();
    await landing.getByRole("button", { name: "Pause" }).click();
    await landing.getByRole("button", { name: "Film only" }).click();
    assert.ok(await landing.locator("h1").isHidden());
    await landing.keyboard.press("Escape");
    assert.ok(await landing.locator("h1").isVisible());
    await landing.goto(`${base}/?t=18`);
    await landing.locator('.world[data-panes="2"]').waitFor();
    assert.equal(await landing.locator(".hold").getAttribute("aria-label"), "Play");
    await landing.emulateMedia({ reducedMotion: "no-preference" });
    await landing.goto(base, { waitUntil: "domcontentloaded" });
    await landing.getByRole("button", { name: "Pause" }).waitFor();
  }
  for (const width of [320, 390, 800, 1440]) {
    await landing.setViewportSize({ width, height: 900 });
    assert.ok(await landing.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capture(landing, `${artifacts}/blood-${width}.png`);
  }
  await cover.close();
  const plain = await localContext(browser, base, { javaScriptEnabled: false });
  const pageWithoutJs = await plain.newPage();
  await pageWithoutJs.goto(base);
  assert.equal(await pageWithoutJs.locator("h1").textContent(), "Phux Blood");
  assert.equal(await pageWithoutJs.getByRole("link", { name: "Stable release" }).getAttribute("href"), "/classic");
  assert.equal(await pageWithoutJs.locator(".transport").isVisible(), false);
  await plain.close();
  const context = await localContext(browser, base, { userAgent: platformVisitors.mac.userAgent, viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], hasTouch: true });
  await context.addInitScript(() => Object.defineProperty(navigator, "maxTouchPoints", { get: () => 0 }));
  // Offline acceptance: never allocate production demo sessions or use real identity.
  await context.routeWebSocket(/wss?:\/\//, socket => socket.close());
  await context.route("**/auth/session", route => route.fulfill({ json: { authenticated: false } }));
  const page = await context.newPage();
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  // The TestFlight form is the one homepage network write; answer it locally.
  const beta: { payload: Record<string, string> | null } = { payload: null };
  await page.route("**/api/beta", async (route) => {
    beta.payload = route.request().postDataJSON() as Record<string, string>;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, status: "invited" }),
    });
  });
  await page.goto(`${base}/classic`);
  assert.ok(!requests.some(url => url.endsWith(".mp4")), "no clips fetched before interaction");
  await declineAnalytics(page);
  await verifyHomeContent(page);
  assert.equal(await page.locator("#live-workspace iframe").count(), 0, "the playground is inline");
  await page.locator("#live-workspace[data-ready]").waitFor();
  assert.equal(await page.locator("#live-workspace img").count(), 0, "the hero workspace uses real HTML, never screenshots");
  assert.equal(await page.locator(".download-primary").getAttribute("href"), "/download/rune", "the primary action downloads the Rune release");
  await page.waitForTimeout(350);
  assert.ok(!requests.some(url => /(?:HeroDemo|PhuxTerminal|VgpuLab\.island)[^/]*\.js|\.glb|\/auth\/session|\/healthz/.test(url)), "first fold skips hosted terminals and 3D assets");
  assert.equal(requests.filter(url => url.endsWith(".wasm")).length, 1, "one local PHUX kernel");
  await verifySpareTerminal(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, `${artifacts}/home-desktop.png`);
  await capture(page, `${artifacts}/home-full.png`, { fullPage: true });
  assert.equal(await page.locator("main video:not(.client-deck video), .reel, .client-details, .tour, #connection-details").count(), 0, "videos belong only to interactive previews");
  assert.equal(await page.locator(".hero-headline, .live-invitation, .features").count(), 0, "the landing carries no slogan block");
  await page.locator(".install-options > summary").click();
  // The dock is an Effect UI island: wait until Fluid's tabs are live.
  await page.locator("#install [role=tab][aria-selected=true]").waitFor();
  const installBox = await page.locator("#install").boundingBox();
  const shellBox = await page.locator("#live-workspace").boundingBox();
  assert.ok(installBox && shellBox && installBox.y < shellBox.y, "install controls lead into the hero workspace");
  assert.equal(await page.locator("#install .install-request").isHidden(), true, "the hero opens on a command, not the request form");
  assert.equal(await page.locator(".beta, #testflight").count(), 0, "the landing carries no separate TestFlight band");
  assert.equal(await page.locator("body > header").count(), 1, "the landing carries one top bar");
  assert.deepEqual(
    await page.locator("body > header nav[aria-label='Primary navigation']").getByRole("link").evaluateAll(links => links.map(link => link.getAttribute("aria-label") ?? (link as HTMLElement).innerText)),
    ["phux", "Docs", "Demos", "GitHub — phux source code"],
    "the top bar carries a recognizable GitHub source badge",
  );
  await verifyInstallDock(page, beta);
  const target = (name: string) => installTab(page, name);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: width < 600 ? 740 : 900 });
    await page.locator(".install-options").evaluate((node: HTMLDetailsElement) => { node.open = false; });
    await page.evaluate(() => window.scrollTo(0, 0));
    const preview = (await page.locator(".client-deck").boundingBox())!;
    assert.ok(preview.y < (width < 600 ? 640 : 600), `the client previews begin within the first screen at ${width}px`);
    const workspace = (await page.locator("#live-workspace").boundingBox())!;
    assert.ok(workspace.height >= 250 && workspace.y < preview.y + preview.height + 100, `live workspace follows the previews at ${width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no closed-state overflow at ${width}px`);
    const downloadBox = (await page.locator(".download-primary").boundingBox())!;
    assert.ok(downloadBox.y + downloadBox.height < (width < 600 ? 500 : 700), `install is in the first view at ${width}px`);
    await page.locator(".install-options > summary").click();
    for (const name of ["Rune", "CLI"]) {
      await target(name).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no overflow with ${name} at ${width}px`);
    }
    assert.ok(await page.locator("#install-cli-copy mark").evaluate((mark) => mark.scrollWidth <= mark.parentElement!.clientWidth + 1), `full install command readable at ${width}px`);
    await page.locator("#beta-note").waitFor({ state: "hidden" });
    await page.locator(".install-options > summary").click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await capture(page, `${artifacts}/home-${width}.png`);
  }
  await page.goto(`${base}/demos`);
  const demoCovers = page.locator(".demo-card img");
  assert.ok(await demoCovers.count() >= 4, "the demo library remains intact");
  for (const cover of await demoCovers.all()) {
    assert.match((await cover.getAttribute("src")) ?? "", /^\/demos\/[^/]+\/cover\.svg$/);
    assert.equal(await cover.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return img.naturalWidth;
    }), 1280, "the illustrated cover decodes without a screenshot fallback");
  }
  await page.goto(`${base}/more`);
  assert.equal(await page.locator("#testflight > h2").innerText(), "phux on iPhone");
  assert.equal(await page.locator("#testflight > p").first().innerText(), "Drive the same terminals from your iPhone. In beta on TestFlight.");
  assert.doesNotMatch(await page.locator("#testflight").innerText(), /Google Play|Play Store|Android/i);
  assert.equal(await page.getByRole("link", { name: /Built for automation/ }).getAttribute("href"), "https://docs.phux.sh/agents");
  assert.ok(await page.locator("#testflight form").isHidden(), "email is optional and does not summon a keyboard");
  await page.locator("#testflight [data-email-invite] > summary").click();
  await page.locator("#testflight input[name=email]").fill("more@example.com");
  await page.locator("#testflight button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#beta-note")?.textContent?.includes("Invite sent") ?? false);
  assert.equal(beta.payload?.email, "more@example.com", "/more still posts the TestFlight request");
  assert.ok(await page.locator("#beta form").isVisible(), "release signup is preserved");
  assert.equal(await page.locator(".install-cmd .copy-command").count(), 2, "alternate installers preserved");
  assert.equal(await page.locator(".rune-install mark").innerText(), "curl -fsSL https://phux.sh/install | sh -s -- --rune", "/more installs the Rune client");
  assert.match(await page.locator(".rune-install p").first().innerText(), /macOS 14 or later, or Linux on x86_64 or arm64\. Linux needs glibc 2\.39\+ \(Ubuntu 24\.04\+\), Vulkan, libxkbcommon-x11\. /);
  assert.deepEqual(
    await page.locator(".rune-archives a").evaluateAll(links => links.map(link => link.getAttribute("href"))),
    ["/download/rune", "/download/rune/linux-x86_64", "/download/rune/linux-aarch64"],
    "/more offers every Rune build",
  );
  await page.goto(`${base}/privacy`);
  assert.equal(await page.getByRole("link", { name: "join the beta" }).getAttribute("href"), "/more#beta");
  assert.equal(await page.getByRole("link", { name: "request access to phux for iPhone" }).getAttribute("href"), "/more#testflight");
  await page.goto(`${base}/telemetry`);
  assert.equal(await page.getByRole("link", { name: "release mailing list" }).getAttribute("href"), "/more#beta");
  await verifyPlayground(page, base, artifacts);

  await verifyHostedShell(page, base, artifacts);
  await verifyHomeAuthReturn(page, base);
  assert.deepEqual(errors, [], "no browser exceptions");
  await context.close();
  await verifyDeviceInstalls(browser, `${base}/classic`, artifacts);
  await verifyLinuxRune(browser, `${base}/classic`, artifacts);
  await verifyEmailFallback(browser, base);
  await verifyStaticHome(browser, `${base}/classic`);
  console.log("PASS home: device installs and beta, local playground and agent hooks, responsive layouts, no-JS, idle budget, legacy auth.");
} finally {
  await browser.close();
  server.stop(true);
}

async function verifySpareTerminal(page: Page) {
  const key = page.getByRole("button", { name: "Open the spare terminal" });
  await key.focus();
  await page.keyboard.press("Enter");
  const shell = page.getByRole("dialog", { name: "localhost / after hours" });
  const input = shell.getByRole("textbox", { name: "Command" });
  await input.fill("fox");
  await input.press("Enter");
  assert.ok(await shell.getByRole("img", { name: /silver fox/ }).isVisible());
  await input.fill("exit");
  await input.press("Enter");
  assert.equal(await shell.count(), 0);
  assert.ok(await key.evaluate(node => document.activeElement === node), "closing restores focus to the spare key");
}
