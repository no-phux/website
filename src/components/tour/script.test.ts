import { describe, expect, test } from "bun:test";
import { HtmlServer } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { Effect } from "effect";
import { Tour, WatchVisibility } from "../../ui/terminal/tour";
import vocabulary from "../../data/vocabulary.json";
import { CHAPTERS, QUICK_RATE, SIGNAL_SECONDS, advanceTour, frameAt, type Playback } from "./script";

/** The tour as the server draws it: the settled first chapter, also the no-JavaScript view. */
const serverTour = () =>
  Effect.runPromise(HtmlServer.renderToHtml(Tour, { suspended: false }, { budget: 0, static: true })).then((rendered) => rendered.html);

const REDUCED = "(prefers-reduced-motion: reduce)";

describe("landing tour", () => {
  test("settled frames are deterministic and have no travelling signals", () => {
    for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
      const frame = frameAt(chapter, Infinity);
      expect(frame).toEqual(frameAt(chapter, Infinity));
      expect(frame.signals).toEqual([]);
      expect(frame.tap).toBeNull();
      expect(Object.values(frame.panes).flatMap((pane) => pane.lines).some((line) => line.typing)).toBe(false);
    }
  });

  test("every animated signal remains bounded and frames do not mutate the script", () => {
    const before = JSON.stringify(CHAPTERS);
    for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
      for (let time = 0; time <= CHAPTERS[chapter]!.seconds; time += 0.1) {
        for (const signal of frameAt(chapter, time).signals) {
          expect(signal.progress).toBeGreaterThanOrEqual(0);
          expect(signal.progress).toBeLessThan(1);
          expect(signal.from).not.toBe(signal.to);
        }
      }
    }
    expect(JSON.stringify(CHAPTERS)).toBe(before);
  });

  test("the opening lap takes about six seconds, then stays in walkthrough pace", () => {
    expect(CHAPTERS.reduce((seconds, chapter) => seconds + chapter.seconds, 0) / QUICK_RATE).toBeCloseTo(5.9);
    let position: Playback = { chapter: 0, time: 0, pace: "quick" };
    for (let tick = 0; tick < 60; tick++) position = advanceTour(position, 0.1);
    expect(position.pace).toBe("walkthrough");
    expect(position.chapter).toBe(0);
    expect(position.time).toBeCloseTo(0.1);
    for (let tick = 0; tick < 200; tick++) position = advanceTour(position, 0.1);
    expect(position.pace).toBe("walkthrough");
  });

  test("pace changes retain wall-clock overshoot", () => {
    const position = advanceTour({ chapter: CHAPTERS.length - 1, time: CHAPTERS.at(-1)!.seconds - 0.06, pace: "quick" }, 0.04);
    expect(position).toMatchObject({ chapter: 0, pace: "walkthrough" });
    expect(position.time).toBeCloseTo(0.02);
    expect(advanceTour(position, 0.1).time).toBeCloseTo(0.12);
    expect(advanceTour({ chapter: 0, time: 0, pace: "quick" }, 0.1).time).toBeCloseTo(0.3);
  });

  test("connections are brisk, with at least 1.5 seconds of settled reading time per chapter", () => {
    expect(SIGNAL_SECONDS).toBeLessThanOrEqual(0.2);
    for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
      const script = CHAPTERS[chapter]!;
      expect(frameAt(chapter, script.seconds - 1.5)).toEqual(frameAt(chapter, Infinity));
      for (const [index, step] of script.steps.entries()) {
        const next = script.steps[index + 1];
        if ("type" in step && next) {
          expect(frameAt(chapter, next.at).panes[step.pane].lines.some((line) => line.typing)).toBe(false);
        }
      }
    }
  });

  test("pane states are the brand ladder, and the story reaches failed and needs you", async () => {
    const seen = new Set<string>();
    for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
      for (let time = 0; time <= CHAPTERS[chapter]!.seconds; time += 0.05) {
        for (const pane of Object.values(frameAt(chapter, time).panes)) seen.add(pane.status);
      }
    }
    for (const status of seen) expect(Object.keys(vocabulary.words)).toContain(status);
    expect(seen).toContain("failed");
    expect(seen).toContain("needs_you");
    const html = await serverTour();
    expect(html).not.toMatch(/[●◆◐○✕]/);
    expect(html).toContain('title="done"');
    expect(html).toContain('viewBox="0 0 16 16"');
  });

  test("static artwork offers a real link without misrepresenting background hosts as live", async () => {
    const html = await serverTour();
    expect(html).toContain('aria-label="Open demo"');
    expect(html).toContain('href="/embed"');
    expect(html).toContain('class="tour-distance" aria-hidden="true"');
    expect(html.match(/class="tour-distant-host /g)).toHaveLength(3);
    expect(html).toContain("api &gt;");
    expect(html).not.toContain("Agents work in the open");
    expect(html).not.toContain("Scripted illustration");
    expect(html).not.toContain('class="tour-bar"');
  });

  test("the server draws a still, settled first chapter that does not claim to play", async () => {
    const html = await serverTour();
    expect(html).toContain('data-playing="false"');
    expect(html).toContain('data-chapter="attach"');
    expect(html).toContain("Finished `release` in 41s");
    expect(html).not.toContain("tour-play");
  });

  test("plays only while motion is allowed, on screen, not paused and not suspended", () =>
    Effect.gen(function* () {
      const tour = Locator.attr("data-chapter");
      const current = HtmlLocator.role("button", { name: "01 Attach" });
      const s = yield* HtmlScene.make(Tour, { suspended: false });
      s.expectMount(WatchVisibility({}))
        .mediaQuery(REDUCED, false)
        .expect(tour)
        .toHaveAttribute("data-playing", "false")
        .mounted(WatchVisibility, true)
        .expect(tour)
        .toHaveAttribute("data-playing", "true")
        .expect(tour)
        .toHaveAttribute("data-pace", "quick")
        .expect(current)
        .toHaveStyle({ "--progress": "0" })
        .frame(50)
        .expect(current)
        .toHaveStyle({ "--progress": String((0.05 * QUICK_RATE) / CHAPTERS[0]!.seconds) })
        .click(HtmlLocator.role("button", { name: "Pause tour" }))
        .expect(tour)
        .toHaveAttribute("data-playing", "false")
        .expect(HtmlLocator.role("button", { name: "Play tour" }))
        .toExist()
        .click(HtmlLocator.role("button", { name: "Play tour" }))
        .props({ suspended: true })
        .expect(tour)
        .toHaveAttribute("data-playing", "false");
    }).pipe(Effect.scoped, Effect.runSync));

  test("reduced motion keeps the settled chapter and offers no playback control", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Tour, { suspended: false });
      s.expectMount(WatchVisibility({}))
        .mounted(WatchVisibility, true)
        .mediaQuery(REDUCED, true)
        .expect(Locator.attr("data-chapter"))
        .toHaveAttribute("data-playing", "false")
        .expect(HtmlLocator.role("button", { name: "Pause tour" }))
        .toBeAbsent()
        .click(HtmlLocator.role("button", { name: "03 Walk away" }))
        .expect(Locator.attr("data-chapter"))
        .toHaveAttribute("data-pace", "walkthrough")
        .expect(HtmlLocator.role("button", { name: "03 Walk away" }))
        .toHaveAttribute("aria-pressed", "true")
        .expect(Locator.tag("p"))
        .toHaveText("Close a client. The server keeps the terminals running.");
    }).pipe(Effect.scoped, Effect.runSync));
});
