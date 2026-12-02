/**
 * Opt-in diagnostics for the native fabric (`?perf`): ten seconds of browser
 * frame timing, long tasks, optical renderer rates, backing pixels and API
 * traffic, measured outside the visual tree's own loop. The measurement is an
 * engine on the panel's `<output>`, which also carries the numbers as data
 * attributes for scripted runs; "Measure again" starts a fresh run.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { engineMount } from "../../../ui/engine.ts";

function measure(output: HTMLOutputElement, report: (text: string) => void) {
  for (const key of Object.keys(output.dataset)) delete output.dataset[key];
  output.dataset["complete"] = "false";
  let raf = 0, last = 0, start = 0, reported = 0, done = false;
  const frames: number[] = [], tasks: number[] = [];
  const resources: PerformanceResourceTiming[] = [];
  const began = performance.now();
  const observers: PerformanceObserver[] = [];
  for (const type of ["longtask", "resource"]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!start || entry.startTime < start) continue;
        if (type === "longtask") tasks.push(entry.duration);
        else if (entry.name.includes("/__scene/")) resources.push(entry as PerformanceResourceTiming);
      }
    });
    observer.observe({ type }); observers.push(observer);
  }
  const summarize = (now: number) => {
    const sorted = [...frames].sort((a, b) => a - b);
    const percentile = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] || 0;
    const canvases = Array.from(document.querySelectorAll<HTMLElement>(".vibe-stage .gpu-scene"))
      .map((scene) => scene.querySelector<HTMLCanvasElement>(scene.dataset["renderer"]?.includes("WebGPU") ? "canvas:not(.scene-fallback)" : "canvas.scene-fallback"))
      .filter((canvas): canvas is HTMLCanvasElement => Boolean(canvas));
    const pixels = canvases.reduce((n, c) => n + c.width * c.height, 0);
    const elapsed = Math.max(.001, (now - start) / 1000);
    const bytes = resources.reduce((n, r) => n + r.encodedBodySize, 0);
    const longtaskSupported = PerformanceObserver.supportedEntryTypes.includes("longtask");
    const renderers = canvases.filter((c) => c.dataset["renderFps"]);
    const rendererText = renderers.map((c) => `${Number(c.dataset["renderFps"]).toFixed(1)} fps${c.dataset["gpuMs"] ? ` / ${Number(c.dataset["gpuMs"]).toFixed(2)}ms GPU` : ""}`).join(" · ");
    const text = `${done ? "Captured" : "Measuring"} · ${elapsed.toFixed(1)}s\n${(frames.length / elapsed).toFixed(1)} browser fps · p95 ${percentile(.95).toFixed(1)}ms\n${longtaskSupported ? `${tasks.length} long tasks · ${tasks.reduce((a, b) => a + b, 0).toFixed(0)}ms` : "Long-task timing unavailable"}\n${rendererText ? `Optics: ${rendererText}\n` : ""}${canvases.length} views · ${(pixels / 1e6).toFixed(2)}M backing pixels\n${resources.length} API requests · ${(bytes / 1024 / elapsed).toFixed(1)} KiB/s\n${Math.round(innerWidth)} × ${Math.round(innerHeight)}`;
    report(text);
    Object.assign(output.dataset, {
      fps: (frames.length / elapsed).toFixed(2), p95: percentile(.95).toFixed(2), apiBytes: String(bytes), requests: String(resources.length),
      longTasks: String(tasks.length), pixels: String(pixels), complete: String(done),
    });
  };
  const sample = (now: number) => {
    if (document.hidden) { last = 0; raf = requestAnimationFrame(sample); return; }
    if (now - began < 2000) { raf = requestAnimationFrame(sample); return; }
    if (!start && document.querySelector('.vibe-stage .gpu-scene[data-ready="false"]')) {
      if (now - reported > 1000) { reported = now; report("Waiting for optical renderers…"); }
      raf = requestAnimationFrame(sample); return;
    }
    if (!start) start = now;
    if (last) frames.push(now - last);
    last = now;
    done = now - start >= 10000;
    if (now - reported > 1000 || done) { reported = now; summarize(now); }
    if (!done) raf = requestAnimationFrame(sample); else observers.forEach((o) => o.disconnect());
  };
  raf = requestAnimationFrame(sample);
  // A run that saw the page hidden measured something else; it says so and stops.
  const invalidate = () => {
    if (done) return;
    cancelAnimationFrame(raf); observers.forEach((o) => o.disconnect());
    report("Visibility changed. Measure again.");
    output.dataset["complete"] = "invalid";
  };
  document.addEventListener("visibilitychange", invalidate);
  return () => { cancelAnimationFrame(raf); observers.forEach((o) => o.disconnect()); document.removeEventListener("visibilitychange", invalidate); };
}

/** One measurement run per `run`; a new run replaces the last. */
const MeasurePerformance = engineMount("MeasurePerformance", { args: { run: Schema.Number } }, {
  acquire: (output: HTMLOutputElement, { run }, emit: (report: string) => void) => {
    const handle = { run, stop: () => {} };
    handle.stop = measure(output, emit);
    output.dataset["run"] = String(run);
    return Object.assign(handle, { output, emit });
  },
  update: (handle, { run }) => {
    if (run === handle.run) return;
    handle.stop();
    handle.run = run;
    handle.stop = measure(handle.output, handle.emit);
    handle.output.dataset["run"] = String(run);
  },
  release: (handle) => handle.stop(),
});

const PerformancePanelMessage = UiSchema.TaggedEnum({
  Reported: { text: Schema.String },
  ClickedMeasureAgain: {},
});

const PerformancePanelDef = Html.component({
  name: "PerformancePanel",
  model: Schema.Struct({ run: Schema.Number, report: Schema.String }),
  message: PerformancePanelMessage,
});

export const PerformancePanel = PerformancePanelDef.make({
  init: () => ({ run: 0, report: "Warming up…" }),
  update: {
    Reported: ($, { text }) => $.evolve({ report: text }),
    ClickedMeasureAgain: ($) => $.evolve({ report: "Warming up…", run: (run) => run + 1 }),
  },
  view: (h, model) =>
    h.aside.class("performance-panel").attr("aria-label", "Measured performance").children(
      h.output.onMount(MeasurePerformance({ run: model.run }).pipe(Mount.map((text) => PerformancePanelMessage.Reported({ text })))).children(model.report),
      h.button.on("click", PerformancePanelMessage.ClickedMeasureAgain()).children("Measure again"),
    ),
});
