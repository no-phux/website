#!/usr/bin/env bun
/** /live/ acceptance against public/: the Rune stage boots, is composed one pane kind at a time, detaches and reattaches. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dir, "../public");
const artifacts = resolve(import.meta.dir, "../.live-check");
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(request) {
    let path = new URL(request.url).pathname;
    if (path.endsWith("/")) path += "index.html";
    const file = Bun.file(resolve(root, `.${path}`));
    return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
  },
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  await mkdir(artifacts, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(String(error)));
  // The favicon is an Astro route, so a server over public/ has none.
  page.on("response", response => response.status() >= 400 && !response.url().endsWith("/favicon.ico") && errors.push(`${response.status()} ${response.url()}`));
  // Rune's DOM mirror takes clicks only when asked to, so the canvas owns the pointer for visitors.
  await page.addInitScript(() => Object.assign(globalThis, { RUNE_AUTOMATION: true }));
  await page.goto(`http://127.0.0.1:${server.port}/live/`);
  // Rune mirrors its tree into the DOM for assistive tech; the mirror is what we drive.
  const detach = page.getByRole("button", { name: "Close the window" });
  await detach.waitFor({ state: "attached", timeout: 60_000 });
  assert.equal(await page.locator("#status").count(), 0, "the loading screen is gone");
  const panes = () => page.getByRole("button", { name: "Close pane" }).count();
  const settle = async (count: number) => {
    for (let tries = 0; tries < 80 && (await panes()) !== count; tries++) await page.waitForTimeout(100);
    return panes();
  };
  assert.equal(await settle(2), 2, "opens on one terminal and a second arrives");
  await page.getByText("Two terminals, one canvas. Now put an agent beside them.").waitFor({ state: "attached" });
  // The dock asks for one kind of pane at a time; each press composes it into the layout tree.
  for (const [n, kind] of [[3, "agent"], [4, "web page"], [5, "live chart"]] as const) {
    await page.getByRole("button", { name: `Add ${kind}` }).click();
    assert.equal(await settle(n), n, `the dock adds a ${kind}`);
  }
  await page.getByText("That is a canvas. Drag a divider, then close the window.").waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Split right" }).first().click();
  assert.equal(await settle(6), 6, "a split adds a pane");
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(artifacts, "attached.png") });
  await detach.click();
  await page.getByText("Window closed.").waitFor({ state: "attached" });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: resolve(artifacts, "detached.png") });
  await page.getByRole("button", { name: "Reattach" }).first().click();
  await page.getByText(/reattached · caught up on \d+ lines/).waitFor({ state: "attached" });
  assert.equal(await panes(), 6, "reattaching keeps every pane");
  assert.deepEqual(errors, [], "no page errors");
  console.log("live: ok");
} finally {
  await browser.close();
  server.stop(true);
}
