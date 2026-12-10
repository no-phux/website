import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { htmlToMarkdown } from "../host/markdown";
import type { mountPlayground } from "../src/features/playground/browser";
import { PLAYGROUND } from "../src/features/playground/scenario";
import type { ModelContextTool } from "../src/webmcp";
import { capture } from "./acceptance-browser";

declare global {
  interface Window {
    phuxDemo: ReturnType<typeof mountPlayground>;
    demoWebMcpTools: Record<string, ModelContextTool>;
  }
}

export async function verifyPlayground(page: Page, base: string, artifacts: string) {
  const requests: string[] = [];
  const sockets: string[] = [];
  page.on("request", request => requests.push(request.url()));
  page.on("websocket", socket => sockets.push(socket.url()));
  await page.addInitScript(() => {
    window.demoWebMcpTools = {};
    Object.defineProperty(document, "modelContext", { value: {
      registerTool: (tool: ModelContextTool) => { window.demoWebMcpTools[tool.name] = tool; },
    } });
  });
  await page.goto(`${base}/?hero=light`);
  const home = page.locator("#live-workspace");
  const runLabel = "Run tests in agent pane";
  await page.getByRole("button", { name: runLabel }).waitFor();
  await page.waitForFunction(() => document.querySelector("#live-workspace")!.getBoundingClientRect().top < innerHeight);
  assert.equal(await home.getByRole("link", { name: "Open playground" }).getAttribute("href"), PLAYGROUND.path);
  assert.equal(await home.getByRole("link", { name: "Open hosted shell" }).getAttribute("href"), "/embed");
  const panelFill = await home.locator("[data-playground]").evaluate(node => getComputedStyle(node).backgroundColor);
  await page.locator("[data-plate=code-mist]").click();
  assert.equal(await home.locator("[data-playground]").evaluate(node => getComputedStyle(node).backgroundColor), panelFill, "theme stills do not recolor the interactive demo");
  await home.getByRole("button", { name: runLabel }).press("Enter");
  assert.equal(await home.getByRole("status").innerText(), "Pane 02 finished the sample tests.");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator(".try-link").click();
  assert.equal(await home.getByRole("status").innerText(), "Pane 02 finished the sample tests.", "scrolling away does not reset the workspace");

  const standaloneStart = requests.length;
  await home.getByRole("link", { name: "Open playground" }).click();
  await page.getByRole("heading", { name: "Try phux." }).waitFor();
  const markdown = htmlToMarkdown(await (await page.request.get(`${base}${PLAYGROUND.path}`)).text());
  assert.match(markdown, /Human shell/);
  assert.match(markdown, /Scenario manifest.*\/try\/manifest\.json/);
  assert.doesNotMatch(markdown, /Scratch/, "the unopened pane is absent from the script-free Markdown");
  const manifest = await page.request.get(`${base}${PLAYGROUND.manifest}`);
  assert.equal(manifest.status(), 200);
  assert.deepEqual((await manifest.json()).interface.actions, PLAYGROUND.actions);
  await page.waitForFunction(name => Boolean(window.demoWebMcpTools[name]), PLAYGROUND.tools.act);
  const readyRequests = requests.length;
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const workspace = page.getByRole("region", { name: "Sample workspace" });
    await workspace.getByRole("button", { name: "Reset", exact: true }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `playground fits at ${width}px`);
    await capture(page, `${artifacts}/try-${width}.png`);
    await workspace.getByRole("button", { name: "Split pane", exact: true }).click();
    const result = workspace.getByRole("status");
    assert.equal(await result.innerText(), "Scratch pane added.");
    assert.equal(await page.evaluate(() => window.phuxDemo.snapshot().panes.length), 3);
    assert.equal(await page.evaluate(() => window.phuxDemo.act("split").accepted), false, "retrying split does not close a pane");
    await workspace.getByRole("button", { name: "Close scratch", exact: true }).click();
    const before = await page.evaluate(() => window.phuxDemo.snapshot());
    await workspace.getByRole("button", { name: runLabel }).press("Enter");
    assert.equal(await result.innerText(), "Pane 02 finished the sample tests.");
    const after = await page.evaluate(() => window.phuxDemo.snapshot());
    assert.equal(after.focused, "human", "running the job does not focus the agent pane");
    assert.deepEqual(after.panes[0], before.panes[0], "the human pane stays intact");
    assert.match(after.panes[1]!.transcript, /18 tests passed/);
    await workspace.getByRole("button", { name: "02 Agent", exact: true }).click();
    assert.match(await workspace.locator("[data-demo-output]").innerText(), /18 tests passed/);
    await workspace.getByText("Inspect pane state", { exact: true }).click();
    const panes = JSON.parse(await workspace.locator("[data-demo-json]").innerText());
    assert.deepEqual(panes.map(({ status }: { status: string }) => status), ["idle", "done"]);
    assert.equal(panes[1].focused, true);
    await workspace.getByText("Inspect pane state", { exact: true }).click();
  }
  const tools = await page.evaluate(async ({ act, snapshot }) => {
    const tools = window.demoWebMcpTools;
    const invalid = await Reflect.apply(tools[act]!.execute, undefined, [null]);
    await tools[act]!.execute({ action: "reset" });
    await tools[act]!.execute({ action: "run-tests" });
    return { invalid, result: await tools[snapshot]!.execute({}), same: window.phuxDemo.snapshot(), readOnly: tools[snapshot]!.annotations.readOnlyHint };
  }, PLAYGROUND.tools);
  assert.equal(tools.invalid.accepted, false, "malformed agent input is rejected without throwing");
  assert.deepEqual(tools.result, tools.same, "WebMCP and page controls share state");
  assert.equal(tools.same.focused, "human");
  assert.match(tools.same.panes[1]!.transcript, /18 tests passed/);
  assert.equal(tools.readOnly, true);
  assert.deepEqual(sockets, [], "no hosted demo connection");
  assert.ok(!requests.some(url => /\.(?:wasm|glb)(?:$|\?)/.test(url) || url.includes("/concepts/vgpu")), "neither route loads the graphics lab or terminal engine");
  assert.ok(!requests.slice(standaloneStart).some(url => url.includes("/fonts/")), "the standalone playground uses system fonts");
  // Chromium can request the document's icon after the controls are already usable.
  const interactionRequests = requests.slice(readyRequests).filter(url => new URL(url).pathname !== "/favicon.svg");
  assert.deepEqual(interactionRequests, [], "interactions request no assets or APIs");
}
