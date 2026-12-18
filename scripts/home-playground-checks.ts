import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { PLAYGROUND } from "../src/features/playground/scenario";
import type { ModelContextTool } from "../src/webmcp";
import { capture } from "./acceptance-browser";

declare global {
  interface Window {
    phuxDemo: {
      snapshot(): { focused: number; paused: boolean; resources: number; panes: { id: number; width: number; tick: number; code: string; error: string }[] };
      act(action: string): unknown;
    };
    demoWebMcpTools: Record<string, ModelContextTool>;
  }
}

export async function verifyPlayground(page: Page, base: string, artifacts: string) {
  const sockets: string[] = [];
  page.on("websocket", socket => sockets.push(socket.url()));
  await page.addInitScript(() => {
    window.demoWebMcpTools = {};
    Object.defineProperty(document, "modelContext", {
      value: { registerTool: (tool: ModelContextTool) => { window.demoWebMcpTools[tool.name] = tool; } },
    });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base);
  const home = page.locator("#live-workspace");
  const snapshot = () => page.evaluate(() => window.phuxDemo.snapshot());
  await home.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.phuxDemo?.snapshot().panes[0]!.tick > 42);
  const manifest = await (await page.request.get(`${base}${PLAYGROUND.manifest}`)).json();
  assert.deepEqual(manifest.interface.actions, PLAYGROUND.actions);
  assert.equal(await home.locator(".hosted-link").getAttribute("href"), "/embed");
  const button = (name: string) => home.getByRole("button", { name, exact: true });
  const divider = home.getByRole("separator");
  assert.equal((await snapshot()).resources, 2);
  const first = (await snapshot()).panes[0]!;
  await divider.press("ArrowRight");
  assert.ok((await snapshot()).panes[0]!.width > first.width);
  const box = (await divider.boundingBox())!;
  await page.mouse.move(box.x, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 70, box.y + box.height / 2);
  await page.mouse.up();
  assert.ok((await snapshot()).panes[0]!.width < first.width);
  await page.evaluate(name => window.demoWebMcpTools[name]!.execute({ action: "next" }), PLAYGROUND.tools.act);
  assert.equal((await snapshot()).focused, 2);
  const field = home.getByRole("textbox");
  await field.fill("sin(x*8+t)");
  await field.press("Enter");
  await page.waitForFunction(() => window.phuxDemo.snapshot().panes[1]!.tick > 42);
  const panes = (await snapshot()).panes;
  assert.equal(panes[1]!.code, "sin(x*8+t)");
  assert.notEqual(panes[0]!.code, panes[1]!.code);
  await button("Detach").click();
  const before = (await snapshot()).panes[1]!.tick;
  await page.waitForFunction(t => window.phuxDemo.snapshot().panes[1]!.tick > t + 2, before);
  await home.getByText("Reattach", { exact: true }).click();
  assert.equal(await field.inputValue(), "sin(x*8+t)");
  await button("Zoom").click();
  assert.equal(await home.locator(".pg-pane:visible").count(), 1);
  await button("Restore").click();
  await field.fill("window.location");
  await field.press("Enter");
  await home.locator(".pg-error:visible").waitFor();
  await button("Close pane").click();
  assert.equal((await snapshot()).focused, 1);
  assert.equal((await snapshot()).resources, 1);
  for (let i = 0; i < 3; i++) await button("Split pane").click();
  assert.equal((await snapshot()).panes.length, 4);
  assert.equal((await snapshot()).resources, 4);
  assert.ok(await button("Split pane").isDisabled());
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capture(home, `${artifacts}/hero-playground-${width}.png`);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => window.phuxDemo.snapshot().paused);
  assert.deepEqual(sockets, []);
}
