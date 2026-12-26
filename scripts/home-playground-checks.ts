import assert from "node:assert/strict";
import type { Page } from "playwright-core";
import { PLAYGROUND } from "../src/features/playground/scenario";
import type { ModelContextTool } from "../src/webmcp";
import { capture } from "./acceptance-browser";

declare global {
  interface Window {
    phuxDemo: {
      snapshot(): { focused: number; paused: boolean; resources: number; view: string; panes: { id: number; tag: string; width: number; x: number; y: number; tick: number; code: string; error: string }[] };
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
  await page.goto(`${base}/classic`);
  const home = page.locator("#live-workspace");
  const snapshot = () => page.evaluate(() => window.phuxDemo.snapshot());
  const settle = () => home.evaluate(async el => {
    await Promise.allSettled(el.getAnimations({ subtree: true }).filter(a => a.timeline === document.timeline && a.effect?.getTiming().iterations === 1).map(a => a.finished));
  });
  await page.waitForSelector("#live-workspace[data-ready]");
  assert.equal(await page.locator(".client-deck video").count(), 0);
  const card = page.locator('[data-client="desktop"]');
  await card.hover();
  await page.waitForFunction(() => (document.querySelector(".client-deck video") as HTMLVideoElement)?.currentTime > 0);
  await page.mouse.move(1,1);
  await page.waitForFunction(() => (document.querySelector(".client-deck video") as HTMLVideoElement).paused);
  await page.locator('[data-client="phone"]').click();
  await page.waitForFunction(() => {
    const track = document.querySelector(".workspace")!;
    const t = -track.getBoundingClientRect().top / (track.clientHeight - innerHeight);
    return Math.abs(t-.64) < .002 && window.phuxDemo.snapshot().view === "phone";
  });
  await settle();
  await home.locator(".pg-more").click();
  await home.getByRole("button", { name:"Split down" }).click();
  assert.equal((await snapshot()).resources, 3);
  await home.getByRole("button", { name:"Close pane" }).click();
  assert.equal((await snapshot()).resources, 2);
  await page.locator(".workspace").evaluate(el => el.scrollIntoView({ block: "start" }));
  await page.waitForFunction(() => window.phuxDemo.snapshot().view === "browser");
  await settle();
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
  const pane = (id: number) => home.locator(`.pg-pane[data-id="${id}"]`);
  await pane(1).dragTo(pane(2));
  await settle();
  assert.equal((await snapshot()).panes[1]!.tag, first.tag, "centre drop swaps real resources");
  await pane(1).dragTo(pane(2), { targetPosition: { x: 120, y: 28 } });
  await settle();
  const stacked = (await snapshot()).panes;
  assert.ok(stacked[1]!.y > 0 && stacked[0]!.tag === first.tag, "edge drop moves above");
  assert.equal((await snapshot()).resources, 2);
  await page.evaluate(name => window.demoWebMcpTools[name]!.execute({ action: "next" }), PLAYGROUND.tools.act);
  assert.equal((await snapshot()).focused, 2);
  const field = home.getByRole("textbox");
  await field.fill("sin(x*8+t)");
  await field.press("Enter");
  await page.waitForFunction(() => window.phuxDemo.snapshot().panes[1]!.tick > 42);
  const panes = (await snapshot()).panes;
  assert.equal(panes[1]!.code, "sin(x*8+t)");
  assert.notEqual(panes[0]!.code, panes[1]!.code);
  for (const [view, progress] of [["desktop", .34], ["phone", .64], ["terminal", .95], ["browser", 0]] as const) {
    await page.locator(".workspace").evaluate((el, t) => {
      scrollTo(0, scrollY + el.getBoundingClientRect().top + (el.clientHeight - innerHeight) * t);
    }, progress);
    await page.waitForFunction(view => window.phuxDemo.snapshot().view === view, view);
    await settle();
    if (view === "phone") {
      assert.equal(await home.locator(".pg-pane:visible").count(), 1);
      await home.locator('.pg-pills [data-target="1"]').click();
      assert.equal((await snapshot()).focused, 1);
      await home.locator('.pg-pills [data-target="2"]').click();
      await settle();
    }
    const current = (await snapshot()).panes;
    assert.deepEqual(current.map(p => [p.tag, p.code]), panes.map(p => [p.tag, p.code]));
    assert.ok(current[1]!.tick >= panes[1]!.tick);
    if (view === "terminal") {
      const command = home.getByRole("textbox", { name: "Local PHUX command" });
      await command.fill("phux ls");
      await command.press("Enter");
      assert.ok((await home.locator(".pg-output").innerText()).includes(first.tag));
      for (const index of [1, 0]) {
        await command.fill("phux swap-pane @1 @2");
        await command.press("Enter");
        assert.equal((await snapshot()).panes[index]!.tag, first.tag);
      }
      for (const axis of ["vertical", "horizontal"]) {
        await command.fill(`phux mv --split ${axis} @2 @1`);
        await command.press("Enter");
        const moved = (await snapshot()).panes[1]!;
        assert.equal(moved.tag, panes[1]!.tag);
        assert.ok(axis === "vertical" ? moved.x > 0 : moved.y > 0);
      }
    }
    await capture(page, `${artifacts}/journey-${view}.png`);
  }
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
  await button("Split down").click();
  assert.ok((await snapshot()).panes[1]!.y > 0);
  await button("Split right").click();
  assert.ok((await snapshot()).panes[2]!.x > 0);
  await button("Split down").click();
  assert.equal((await snapshot()).panes.length, 4);
  assert.equal((await snapshot()).resources, 4);
  assert.ok(await button("Split right").isDisabled());
  assert.ok(await button("Split down").isDisabled());
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForFunction(() => document.querySelector(".pg-stage")!.clientWidth === document.body.clientWidth);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await capture(home, `${artifacts}/hero-playground-${width}.png`);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => window.phuxDemo.snapshot().paused);
  assert.deepEqual(sockets, []);
}
