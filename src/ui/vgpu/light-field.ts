/**
 * The light lab's optical field: the vgpu WebGPU scene, with a Canvas stand-in
 * while WebGPU warms up or when it is unavailable. `LightField` is an Effect UI
 * component; the scene itself is an engine (src/ui/engine.ts) on its
 * `.gpu-scene` element, started when the element is in the document and
 * released, GPU lease and all, when it leaves.
 *
 * Everything the scene reads each frame (its settings, whether its view is
 * detached or active, the glass it refracts through, reduced motion and page
 * visibility) arrives as args; `update` swaps them in without restarting the
 * scene. Pointer input comes from the element itself, or from the enclosing
 * `.vibe-stage` when the field sits under other content (`pointer: "stage"`).
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import atmosphere from "../../components/prototype/vgpu/atmosphere.wgsl";
import { createRenderMetrics } from "../../components/prototype/vgpu/gpu-metrics";
import { gpuPool, opticalBackingSize, opticalFrameDeadline, startOpticalWarmup } from "../../components/prototype/vgpu/gpu-runtime";
import { drawFallback } from "../../components/prototype/vgpu/scene-fallback";
import { createMotion, ease, type Pointer, type SceneGlass, type SceneSettings } from "../../components/prototype/vgpu/scene-motion";
import { engineMount } from "../engine.ts";

const Vec3 = Schema.Tuple([Schema.Number, Schema.Number, Schema.Number]);
export const SceneSettingsSchema = Schema.Struct({
  speed: Schema.Number,
  amplitude: Schema.Number,
  shape: Schema.Number,
  color: Vec3,
  burst: Schema.Number,
  paused: Schema.Boolean,
  sceneTime: Schema.optional(Schema.Number),
});
export const SceneGlassSchema = Schema.Struct({
  rects: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number])),
  pulse: Schema.optional(Schema.Number),
  necks: Schema.optional(Schema.Array(Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number, Schema.Number]))),
});

const FieldArgs = {
  variant: Schema.Number,
  miniature: Schema.Boolean,
  ambient: Schema.Boolean,
  /** Where pointer input comes from: the field itself, or its `.vibe-stage`. */
  pointer: Schema.Literals(["self", "stage"]),
  active: Schema.Boolean,
  detached: Schema.Boolean,
  settings: SceneSettingsSchema,
  /** The liquid world's glass; absent for the archive's fields. Its `pulse` counts impulses (a split, a button). */
  glass: Schema.NullOr(SceneGlassSchema),
  reducedMotion: Schema.Boolean,
  visible: Schema.Boolean,
};
type FieldArgs = { readonly [K in keyof typeof FieldArgs]: (typeof FieldArgs)[K]["Type"] };

export type FieldEvent = { readonly renderer: string } | { readonly ready: true };

/** The live values the render loop reads; `update` writes them. */
type Live = {
  settings: SceneSettings;
  detached: boolean;
  active: boolean;
  glass: SceneGlass | null;
  /** How many pulses the glass has had; a new one starts its light response. */
  pulses: number;
  reduced: boolean;
  visible: boolean;
};

const toSettings = (settings: FieldArgs["settings"]): SceneSettings => ({
  speed: settings.speed,
  amplitude: settings.amplitude,
  shape: settings.shape,
  color: [...settings.color],
  burst: settings.burst,
  paused: settings.paused,
  ...(settings.sceneTime === undefined ? {} : { sceneTime: settings.sceneTime }),
});
/** `pulseAt` is when the glass last pulsed, on the page's clock; the args carry only a count of pulses. */
const toGlass = (glass: FieldArgs["glass"], pulseAt: number | undefined): SceneGlass | null =>
  glass === null
    ? null
    : {
        rects: glass.rects.map((rect) => [...rect]),
        ...(pulseAt === undefined ? {} : { pulse: pulseAt }),
        ...(glass.necks === undefined ? {} : { necks: glass.necks.map((neck) => [...neck]) }),
      };

function liveOf(args: FieldArgs, pulseAt?: number): Live {
  return {
    settings: toSettings(args.settings),
    detached: args.detached,
    active: args.active,
    glass: toGlass(args.glass, pulseAt),
    pulses: args.glass?.pulse ?? 0,
    reduced: args.reducedMotion,
    visible: args.visible,
  };
}

/** Starts the field on its `.gpu-scene` container; returns the function that stops it. */
function startField(container: HTMLElement, args: FieldArgs, live: Live, emit: (event: FieldEvent) => void) {
  const { variant, miniature, ambient } = args;
  const element = container.querySelector<HTMLCanvasElement>("canvas:not(.scene-fallback)")!;
  const fallbackCanvas = container.querySelector<HTMLCanvasElement>("canvas.scene-fallback")!;
  const liquid = live.glass !== null;
  let disposed = false, fallbackStarted = false, onScreen = true;
  let cancelWarmup = () => {};
  let releaseGpu = () => {}, disposeSurface = () => {}, disposeField = () => {}, disposeMetrics = () => {};
  let stop = () => {}, fallbackStop = () => {}, removeErrorListener = () => {};
  const cleanupGpu = () => {
    stop(); removeErrorListener(); disposeMetrics(); disposeField(); disposeSurface(); releaseGpu();
    stop = removeErrorListener = disposeMetrics = disposeField = disposeSurface = releaseGpu = () => {};
  };
  const settings = { get current() { return live.settings; } };
  const detached = { get current() { return live.detached; } };
  const reduced = { get matches() { return live.reduced; } };
  const bootStartedAt = performance.now();
  let stageStartedAt = bootStartedAt, stage = "";
  const bootStage = (next: string) => {
    const now = performance.now();
    for (const node of [element, container]) {
      if (stage) node.dataset[`boot${stage[0]!.toUpperCase() + stage.slice(1)}Ms`] = (now - stageStartedAt).toFixed(1);
      node.dataset["bootStage"] = next;
      node.dataset["bootStartedAt"] = bootStartedAt.toFixed(1);
      node.dataset["bootStageStartedAt"] = now.toFixed(1);
      node.dataset["bootElapsedMs"] = (now - bootStartedAt).toFixed(1);
    }
    stage = next; stageStartedAt = now;
  };
  const visibility = new IntersectionObserver((entries) => { onScreen = entries[0]?.isIntersecting ?? false; }, { rootMargin: "120px" });
  visibility.observe(element);
  let resizeDirty = true;
  const resize = new ResizeObserver(() => { resizeDirty = true; });
  resize.observe(element);
  element.style.opacity = "1";
  const pointer: Pointer = { x: 0, y: 0, active: 0 };
  const source: HTMLElement = args.pointer === "stage" ? container.closest<HTMLElement>(".vibe-stage") ?? element : element;
  const move = (event: PointerEvent) => {
    const box = source.getBoundingClientRect();
    pointer.x = (event.clientX - box.left) / Math.max(box.width, 1) * 2 - 1;
    pointer.y = 1 - (event.clientY - box.top) / Math.max(box.height, 1) * 2;
    pointer.active = 1;
  };
  const leave = () => { pointer.active = 0; };
  source.addEventListener("pointermove", move, { passive: true });
  if (source !== element) source.addEventListener("pointerdown", move, { passive: true });
  source.addEventListener("pointerleave", leave);
  const showCanvas = (label: string) => {
    if (disposed) return;
    fallbackStop();
    element.style.opacity = "0";
    emit({ renderer: label });
    fallbackStop = drawFallback(fallbackCanvas, variant, settings, detached, pointer, reduced, miniature, () => onScreen && live.active && live.visible, () => { if (!disposed) emit({ ready: true }); }, liquid);
  };
  const useFallback = (error: unknown) => {
    if (disposed || fallbackStarted) return;
    fallbackStarted = true;
    cancelWarmup();
    cleanupGpu(); bootStage("fallback");
    container.dataset["bootPreview"] = "canvas";
    console.info("PHUX light field: using Canvas renderer", error);
    showCanvas("Canvas · optical field");
  };
  const boot = async () => {
    bootStage("import");
    const { surface, effect, frame, timer } = await import("vgpu");
    if (disposed || fallbackStarted) return;
    bootStage("acquire");
    const lease = await gpuPool.acquire();
    const context = lease.gpu;
    releaseGpu = lease.release;
    if (disposed || fallbackStarted) { releaseGpu(); return; }
    void context.lost.then((info) => { if (!disposed && info.reason !== "destroyed") useFallback(info.message); });
    let cssWidth = element.clientWidth, cssHeight = element.clientHeight, lastDpr = devicePixelRatio;
    const desiredSize = () => {
      cssWidth = element.clientWidth; cssHeight = element.clientHeight;
      return opticalBackingSize(cssWidth, cssHeight, devicePixelRatio, ambient, miniature);
    };
    bootStage("surface");
    const target = surface(context, element, { autoResize: false, size: desiredSize() });
    disposeSurface = () => target.dispose();
    const gpuTimer = context.gpu.features.has("timestamp-query") ? timer(context) : undefined;
    const metrics = createRenderMetrics(element, lease.id, gpuTimer);
    disposeMetrics = () => metrics.dispose();
    let motion = createMotion(live.settings);
    const current = motion(live.settings, live.detached, pointer, live.reduced);
    const rect = element.getBoundingClientRect();
    const data = {
      timing: [current.time, rect.width / Math.max(rect.height, 1), variant, 0],
      scene: [current.amplitude, current.to, current.spread, miniature ? 0.72 : 0.82],
      color: [...current.color, 1], pointer: [0, 0, 0, 0],
      morph: [current.from, current.to, current.progress, 0],
      topology: [Math.max(cssWidth, 1), Math.max(cssHeight, 1), target.size[0], target.size[1]],
      glass0: [0, 0, 0, 0], glass1: [0, 0, 0, 0], glass2: [0, 0, 0, 0], glass3: [0, 0, 0, 0], glassMeta: [0, 0, 0, 0],
      neck0: [0, 0, 0, 0], neck1: [0, 0, 0, 0], neck2: [0, 0, 0, 0], neckRadii: [0, 0, 0, 0],
    };
    const updateGlass = () => {
      const glass = live.glass;
      const rects = (glass?.rects ?? []).filter((rect) => rect.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0).slice(0, 4);
      data.glass0 = rects[0] ?? [0, 0, 0, 0]; data.glass1 = rects[1] ?? [0, 0, 0, 0];
      data.glass2 = rects[2] ?? [0, 0, 0, 0]; data.glass3 = rects[3] ?? [0, 0, 0, 0];
      // Fixed-size uniforms keep malformed/extreme layout data out of the GPU.
      // Endpoints may briefly leave the viewport while a pane buds or retracts.
      const necks = rects.length === 0 ? [] : (glass?.necks ?? [])
        .filter((neck) => neck.length === 5 && neck.every(Number.isFinite) && neck[4] > 0)
        .slice(0, 3).map((neck) => [
          ...neck.slice(0, 4).map((value) => Math.max(-0.5, Math.min(1.5, value))),
          Math.min(neck[4], 0.12),
        ]);
      data.neck0 = necks[0]?.slice(0, 4) ?? [0, 0, 0, 0];
      data.neck1 = necks[1]?.slice(0, 4) ?? [0, 0, 0, 0];
      data.neck2 = necks[2]?.slice(0, 4) ?? [0, 0, 0, 0];
      data.neckRadii = [necks[0]?.[4] ?? 0, necks[1]?.[4] ?? 0, necks[2]?.[4] ?? 0, necks.length];
      const neckKey = necks.map((neck) => neck.map((value) => value.toFixed(6)).join(",")).join(";");
      if (element.dataset["glassNecks"] !== neckKey) {
        element.dataset["glassNecks"] = neckKey; element.dataset["glassNeckCount"] = String(necks.length);
      }
      const pulse = glass?.pulse;
      const age = pulse === undefined ? Infinity : performance.now() - pulse;
      const responding = !live.reduced && Number.isFinite(age) && age >= 0 && age < 1500;
      // A short, eased attack avoids a hard lighting flash. Hidden views do
      // not render or replay the impulse when they return after it settles.
      const energy = responding ? ease(Math.min(age / 70, 1)) * ease(1 - age / 1500) : 0;
      const pulseAge = responding ? age / 1000 : 0;
      data.glassMeta = [rects.length, energy, pulseAge, liquid ? 1 : 0];
      element.dataset["opticalWorld"] = liquid ? "liquid" : "archive";
      element.dataset["glassEnergy"] = energy.toFixed(3);
      const key = rects.map((rect) => rect.map((value) => value.toFixed(5)).join(",")).join(";");
      if (element.dataset["glassLayout"] !== key) {
        element.dataset["glassLayout"] = key; element.dataset["glassCount"] = String(rects.length);
      }
      return `${key}/${neckKey}/${energy.toFixed(5)}/${pulseAge.toFixed(4)}`;
    };
    updateGlass();
    const field = effect(context, atmosphere, { set: { params: data } });
    disposeField = () => field.dispose();
    bootStage("compile");
    await field.compile(target);
    if (disposed || fallbackStarted) return;
    motion = createMotion(live.settings);
    const first = motion(live.settings, live.detached, pointer, live.reduced);
    data.timing[0] = first.time; data.scene[0] = first.amplitude;
    data.color = [...first.color, 1]; data.morph = [first.from, first.to, first.progress, 0];
    updateGlass();
    field.set({ params: data });
    const submitted = frame(context, (currentFrame) => currentFrame.pass(target, field));
    bootStage("settled");
    await submitted.done;
    bootStage("queue");
    await context.gpu.queue.onSubmittedWorkDone();
    if (disposed || fallbackStarted) return;
    cancelWarmup();
    fallbackStop(); fallbackStop = () => {};
    element.style.opacity = "1";
    bootStage("ready");
    container.dataset["bootPreview"] = "webgpu";
    emit({ ready: true });
    emit({ renderer: "vgpu · WebGPU · optical field" });
    removeErrorListener = context.onError((error) => useFallback(error));
    let raf = 0, nextFrame = 0, lastStaticKey = "", lastGlassKey = "", lastMotion = 0;
    const drawCurrentState = (now: number) => {
      const cpuStart = performance.now();
      const state = live.settings;
      const glassKey = updateGlass();
      if (glassKey !== lastGlassKey) { lastGlassKey = glassKey; lastMotion = now; }
      const current = motion(state, live.detached, pointer, live.reduced);
      // A paused/reduced-motion view renders on changes instead of submitting empty frames.
      let staticKey = "";
      if (state.paused || live.reduced) {
        staticKey = [current.from, current.to, current.progress, current.amplitude, current.spread, ...current.color, current.pointer.x, current.pointer.y, current.burst].map((value) => value.toFixed(5)).join("/") + "/" + glassKey;
        if (staticKey === lastStaticKey && !resizeDirty) { metrics.idle(); return; }
      }
      lastStaticKey = staticKey;
      if (resizeDirty) target.resize(desiredSize());
      frame(context, (currentFrame) => {
        const size = target.size;
        data.timing = [current.time, size[0] / Math.max(size[1], 1), variant, 0];
        data.scene = [current.amplitude, current.to, current.spread, miniature ? 0.72 : 0.82];
        data.color = [...current.color, 1];
        data.pointer = [current.pointer.x, current.pointer.y, current.pointer.active, current.burst];
        data.morph = [current.from, current.to, current.progress, 0];
        data.topology = [Math.max(cssWidth, 1), Math.max(cssHeight, 1), size[0], size[1]];
        field.set({ params: data });
        const span = metrics.sample(now);
        currentFrame.pass(span ? { target, timer: span } : { target }, field);
      });
      resizeDirty = false;
      element.dataset["shape"] = String(current.to);
      element.dataset["morph"] = current.progress.toFixed(3);
      metrics.submitted(now, performance.now() - cpuStart);
    };
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      if (lastDpr !== devicePixelRatio) { lastDpr = devicePixelRatio; resizeDirty = true; }
      if (!live.visible || !onScreen || !live.active) { metrics.idle(); return; }
      // An untouched ambient field drifts slowly; half rate is indistinguishable
      // and halves its GPU cost. Pointer or glass motion restores full rate.
      const lively = !ambient || pointer.active > 0 || now - lastMotion < 700;
      const interval = live.reduced ? 1000 / 12 : miniature ? 1000 / 24 : lively ? 1000 / 60 : 1000 / 30;
      const deadline = opticalFrameDeadline(now, nextFrame, interval);
      if (deadline === undefined) return;
      nextFrame = deadline;
      try { drawCurrentState(now); }
      catch (error) { useFallback(error); }
    };
    raf = requestAnimationFrame(render);
    stop = () => cancelAnimationFrame(raf);
  };
  const warmup = startOpticalWarmup(() => {
    if (disposed || fallbackStarted) return;
    container.dataset["bootPreview"] = "canvas-warmup";
    showCanvas("Canvas · warming WebGPU");
  });
  cancelWarmup = warmup.cancel;
  void warmup.during(boot()).catch(useFallback);
  return () => {
    disposed = true; cancelWarmup();
    visibility.disconnect(); resize.disconnect();
    cleanupGpu(); fallbackStop();
    source.removeEventListener("pointermove", move);
    source.removeEventListener("pointerdown", move);
    source.removeEventListener("pointerleave", leave);
  };
}

/** Runs the optical field on a `.gpu-scene` element for as long as it is in the document. */
export const RunLightField = engineMount("RunLightField", { args: FieldArgs }, {
  acquire: (container: HTMLElement, args, emit: (event: FieldEvent) => void) => {
    const live = liveOf(args);
    return { live, stop: startField(container, args, live, emit) };
  },
  update: (handle, args) => {
    const pulsed = (args.glass?.pulse ?? 0) !== handle.live.pulses;
    Object.assign(handle.live, liveOf(args, pulsed ? performance.now() : handle.live.glass?.pulse));
  },
  release: (handle) => handle.stop(),
});

export const LightFieldProps = Schema.Struct({
  ...FieldArgs,
});
export type LightFieldProps = typeof LightFieldProps.Type;

const LightFieldMessage = UiSchema.TaggedEnum({
  ChangedRenderer: { label: Schema.String },
  ReadiedField: {},
});

const LightFieldDef = Html.component({
  name: "LightField",
  props: LightFieldProps,
  model: Schema.Struct({ renderer: Schema.String, ready: Schema.Boolean }),
  message: LightFieldMessage,
});

/** One optical field: a WebGPU canvas over its Canvas stand-in, labelled with the renderer in use. */
export const LightField = LightFieldDef.make({
  init: () => ({ renderer: "Preparing light field", ready: false }),
  update: {
    ChangedRenderer: ($, { label }) => $.evolve({ renderer: label }),
    ReadiedField: ($) => $.evolve({ ready: true }),
  },
  view: (h, model) =>
    h.div
      .class("gpu-scene")
      .attrs({ "data-renderer": model.renderer, "data-ready": String(model.ready) })
      .onMount(
        RunLightField(h.props).pipe(
          Mount.map((event) => ("renderer" in event ? LightFieldMessage.ChangedRenderer({ label: event.renderer }) : LightFieldMessage.ReadiedField())),
        ),
      )
      .children(
        h.canvas.class("scene-fallback").attr("aria-hidden", "true"),
        h.canvas.attr("aria-label", "Live refractive light field; move the pointer to bend its horizon"),
        !h.props.miniature && h.span.class("render-label").children(model.renderer),
      ),
});

/** The props of a field, with the defaults the lab's scenes share. */
export function fieldProps(options: {
  readonly variant: number;
  readonly settings: SceneSettings;
  readonly reducedMotion: boolean;
  readonly visible: boolean;
  readonly miniature?: boolean;
  readonly ambient?: boolean;
  readonly pointer?: "self" | "stage";
  readonly active?: boolean;
  readonly detached?: boolean;
  readonly glass?: SceneGlass | null;
}): LightFieldProps {
  return {
    variant: options.variant,
    settings: options.settings,
    reducedMotion: options.reducedMotion,
    visible: options.visible,
    miniature: options.miniature ?? false,
    ambient: options.ambient ?? false,
    pointer: options.pointer ?? "self",
    active: options.active ?? true,
    detached: options.detached ?? false,
    glass: options.glass ?? null,
  };
}
