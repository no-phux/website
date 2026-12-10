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
  page.on("request", (request) => requests.push(request.url()));
  page.on("websocket", (socket) => sockets.push(socket.url()));
  await page.addInitScript(() => {
    window.demoWebMcpTools = {};
    Object.defineProperty(document, "modelContext", {
      value: {
        registerTool: (tool: ModelContextTool) => {
          window.demoWebMcpTools[tool.name] = tool;
        },
      },
    });
  });

  await page.goto(`${base}/?hero=light`);
  const home = page.locator("#live-workspace");
  await home.locator("[data-demo-ready]").waitFor();
  assert.equal(await home.locator(".hosted-link").getAttribute("href"), "/embed");
  assert.equal(await home.getByRole("link", { name: "Agent manifest" }).getAttribute("href"), PLAYGROUND.manifest);

  const manifest = await page.request.get(`${base}${PLAYGROUND.manifest}`);
  assert.equal(manifest.status(), 200);
  const manifestBody = await manifest.json();
  assert.deepEqual(manifestBody.interface.actions, PLAYGROUND.actions);
  assert.deepEqual(manifestBody.interface.commands, PLAYGROUND.commands);

  const markdown = htmlToMarkdown(await (await page.request.get(`${base}/`)).text());
  assert.match(markdown, /@1 shell/);
  assert.match(markdown, /Agent manifest.*\/playground\.json/);
  assert.doesNotMatch(markdown, /@3 logs/, "the unopened split pane stays out of script-free Markdown");

  await page.waitForFunction((name) => Boolean(window.demoWebMcpTools[name]), PLAYGROUND.tools.exec);
  const readyRequests = requests.length;

  // Test finish switching stays crisp without layout or contrast breakage.
  await home.getByRole("button", { name: "Stardust finish", exact: true }).click();
  assert.equal(await home.getAttribute("data-finish"), "stardust");
  await home.getByRole("button", { name: "Arena finish", exact: true }).click();
  assert.equal(await home.getAttribute("data-finish"), "arena");

  // Type a real phux command in pane @1 and verify @2 updates while @1 keeps focus.
  const input = home.getByRole("textbox", { name: "phux demo command" });
  await input.fill("phux run @2 cargo test");
  await input.press("Enter");
  const afterTyped = await page.evaluate(() => window.phuxDemo.snapshot());
  assert.equal(afterTyped.focused, "human", "running a job in @2 does not steal focus from @1");
  assert.match(afterTyped.panes[1]!.transcript, /42 passed/);
  assert.equal(afterTyped.panes[1]!.status, "done");

  // Scrolling away and back never resets the workspace.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal((await page.evaluate(() => window.phuxDemo.snapshot())).panes[1]!.status, "done");

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await home.getByRole("button", { name: "Reset", exact: true }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `hero playground fits at ${width}px`);
    await capture(page, `${artifacts}/hero-playground-${width}.png`);

    await home.getByRole("button", { name: "Split pane", exact: true }).click();
    assert.equal(await page.evaluate(() => window.phuxDemo.snapshot().panes.length), 3);
    assert.equal(await page.evaluate(() => window.phuxDemo.act("split").accepted), false, "retrying split never closes a pane");
    await home.getByRole("button", { name: "Close split pane", exact: true }).click();
    assert.equal(await page.evaluate(() => window.phuxDemo.snapshot().panes.length), 2);

    await home.locator('[data-demo-cmd="phux run @2 cargo test"]').click();
    assert.equal((await page.evaluate(() => window.phuxDemo.snapshot())).focused, "human");
    assert.match((await page.evaluate(() => window.phuxDemo.snapshot())).panes[1]!.transcript, /42 passed/);

    await home.getByRole("button", { name: "JSON", exact: true }).click();
    const panes = JSON.parse(await home.locator("[data-demo-json]").innerText());
    assert.deepEqual(panes.map(({ status }: { status: string }) => status), ["idle", "done"]);
    await home.getByRole("button", { name: "JSON", exact: true }).click();
  }

  const tools = await page.evaluate(async ({ act, exec, snapshot }) => {
    const map = window.demoWebMcpTools;
    const invalid = await Reflect.apply(map[act]!.execute, undefined, [null]);
    await map[act]!.execute({ action: "reset" });
    await map[exec]!.execute({ command: "phux run @2 npm test" });
    return {
      invalid,
      result: await map[snapshot]!.execute({}),
      same: window.phuxDemo.snapshot(),
      readOnly: map[snapshot]!.annotations.readOnlyHint,
    };
  }, PLAYGROUND.tools);

  assert.equal(tools.invalid.accepted, false, "malformed agent input is rejected without throwing");
  assert.deepEqual(tools.result, tools.same, "WebMCP and page controls share state");
  assert.equal(tools.same.focused, "human");
  assert.match(tools.same.panes[1]!.transcript, /npm test/);
  assert.equal(tools.readOnly, true);
  assert.deepEqual(sockets, [], "no hosted demo WebSocket");
  assert.ok(
    !requests.some((url) => /\.(?:wasm|glb)(?:$|\?)/.test(url) || url.includes("/concepts/vgpu")),
    "the homepage never loads the graphics lab or terminal WASM",
  );
  const interactionRequests = requests.slice(readyRequests).filter((url) => new URL(url).pathname !== "/favicon.svg");
  assert.deepEqual(interactionRequests, [], "interactions request no assets or APIs");
}
