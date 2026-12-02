/**
 * A view of real libghostty-vt state: VT text in, a painted cell grid out. It
 * neither starts nor connects a shell. `GhosttySurface` is an Effect UI
 * component; the emulator is an engine (src/ui/engine.ts) on its host element,
 * which writes each new frame (`vt`) into a terminal sized to the element and
 * paints it on the component's canvas. It paints only while the element is on
 * screen, the page is visible and the view is `active`.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { getGhosttyEngine, ghosttyLicenseUrl, ghosttyNoticeUrl, type GhosttyEngine, type GhosttyGrid, type GhosttyTerminal, type RGB } from "../../lib/ghostty-vt";
import { engineMount } from "../../ui/engine.ts";

const cssColor = (color: RGB) => `rgb(${color.join(",")})`;
const bounded = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const resetFrame = "\x1b[0m\x1b[?25l\x1b[H\x1b[2J";
export function plainText(value: string) {
  return value.replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/\r/g, "");
}
function paintGrid(context: CanvasRenderingContext2D, grid: GhosttyGrid, cellWidth: number, cellHeight: number) {
  // Backgrounds first, so a wide glyph cannot be covered by its spacer cell.
  for (let row = 0; row < grid.rows; row++) {
    const cells = grid.cells.slice(row * grid.cols, (row + 1) * grid.cols);
    for (let col = 0; col < cells.length; col++) {
      const bg = cells[col]!.bg;
      if (!bg) continue; // The default background is the surrounding glass.
      context.fillStyle = cssColor(bg);
      context.fillRect(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
    }
    for (let col = 0; col < cells.length; col++) {
      const cell = cells[col]!;
      if (!cell.text.trim()) continue;
      context.fillStyle = cssColor(cell.fg ?? grid.defaultFg);
      context.fillText(cell.text, col * cellWidth, row * cellHeight);
    }
  }
}

type SurfaceEvent = { readonly status: "ready" } | { readonly status: "error"; readonly error: string };
type Live = { vt: string; active: boolean; visible: boolean };

function startSurface(element: HTMLElement, fontSize: number, live: Live, emit: (event: SurfaceEvent) => void) {
  const surface = element.querySelector("canvas")!;
  const maybeContext = surface.getContext("2d", { alpha: true });
  if (!maybeContext) {
    emit({ status: "error", error: "Canvas rendering is unavailable." });
    return { redraw: () => {}, dispose: () => {} };
  }
  const context: CanvasRenderingContext2D = maybeContext;
  let terminal: GhosttyTerminal | undefined;
  let cols = 0, rows = 0, frame = 0;
  let disposed = false, inFlight = false, onScreen = false, dirty = true, failed = false, ready = false;
  const size = bounded(fontSize, 7, 24);
  const canPaint = () => !disposed && live.visible && onScreen && live.active;
  const requestPaint = () => {
    dirty = true;
    if (!canPaint() || frame || inFlight || failed) return;
    frame = requestAnimationFrame(() => { frame = 0; void paint(); });
  };
  const geometry = () => {
    const box = surface.getBoundingClientRect();
    const width = surface.clientWidth || box.width, height = surface.clientHeight || box.height;
    context.font = `${size}px "Paper Mono", ui-monospace, monospace`;
    const cellWidth = Math.max(1, context.measureText("M").width), cellHeight = size * 1.3;
    return { width, height, cellWidth, cellHeight, cols: bounded(Math.floor(width / cellWidth), 8, 180), rows: bounded(Math.floor(height / cellHeight), 2, 80) };
  };
  function drawSurface(grid: GhosttyGrid, box: ReturnType<typeof geometry>) {
    const dpr = bounded(window.devicePixelRatio || 1, 1, 2);
    surface.width = Math.ceil(box.width * dpr); surface.height = Math.ceil(box.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, box.width, box.height);
    context.font = `${size}px "Paper Mono", ui-monospace, monospace`;
    context.textBaseline = "top";
    paintGrid(context, grid, box.cellWidth, box.cellHeight);
    surface.dataset["cols"] = String(cols); surface.dataset["rows"] = String(rows);
  }
  function applyFrame(engine: GhosttyEngine) {
    const box = geometry();
    if (box.width < 1 || box.height < 1) { dirty = false; return; }
    terminal ??= engine.createTerminal(box.cols, box.rows);
    if (cols !== box.cols || rows !== box.rows) terminal.resize(box.cols, box.rows, box.cellWidth, box.cellHeight);
    cols = box.cols; rows = box.rows;
    terminal.write(resetFrame + live.vt);
    drawSurface(terminal.grid(), box);
    dirty = false;
    if (!ready) { ready = true; emit({ status: "ready" }); }
  }
  function showError(cause: unknown) {
    failed = true;
    terminal?.dispose(); terminal = undefined;
    if (disposed) return;
    emit({ status: "error", error: cause instanceof Error ? cause.message : "Terminal engine unavailable." });
  }
  async function paint() {
    if (!canPaint()) return;
    inFlight = true;
    try {
      const engine = await getGhosttyEngine();
      if (canPaint()) applyFrame(engine);
    } catch (cause) {
      showError(cause);
    } finally {
      inFlight = false;
      if (dirty && canPaint() && !failed) requestPaint();
    }
  }
  const resize = new ResizeObserver(requestPaint);
  resize.observe(element);
  const intersection = new IntersectionObserver((entries) => { onScreen = entries[0]?.isIntersecting ?? false; if (onScreen) requestPaint(); });
  intersection.observe(element);
  void document.fonts?.ready.then(() => requestPaint());
  requestPaint();
  return {
    redraw: requestPaint,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect(); intersection.disconnect();
      terminal?.dispose();
    },
  };
}

/** Paints `vt` with libghostty-vt on the host element's canvas, repainting on each change. */
export const PaintTerminal = engineMount("PaintTerminal", {
  args: { vt: Schema.String, fontSize: Schema.Number, active: Schema.Boolean, visible: Schema.Boolean },
}, {
  acquire: (element: HTMLElement, { vt, fontSize, active, visible }, emit: (event: SurfaceEvent) => void) => {
    const live: Live = { vt, active, visible };
    return { live, ...startSurface(element, fontSize, live, emit) };
  },
  update: (handle, { vt, active, visible }) => {
    const changed = handle.live.vt !== vt || handle.live.active !== active || handle.live.visible !== visible;
    Object.assign(handle.live, { vt, active, visible });
    if (changed) handle.redraw();
  },
  release: (handle) => handle.dispose(),
});

export const GhosttySurfaceProps = Schema.Struct({
  vt: Schema.String,
  label: Schema.String,
  fontSize: Schema.Number,
  className: Schema.String,
  active: Schema.Boolean,
  visible: Schema.Boolean,
});
export type GhosttySurfaceProps = typeof GhosttySurfaceProps.Type;

const GhosttySurfaceMessage = UiSchema.TaggedEnum({
  ReadiedTerminal: {},
  FailedTerminal: { error: Schema.String },
});

const GhosttySurfaceDef = Html.component({
  name: "GhosttySurface",
  props: GhosttySurfaceProps,
  model: Schema.Struct({ status: Schema.Literals(["waiting", "ready", "error"]), error: Schema.String }),
  message: GhosttySurfaceMessage,
});

export const GhosttySurface = GhosttySurfaceDef.make({
  init: () => ({ status: "waiting" as const, error: "" }),
  update: {
    ReadiedTerminal: ($) => ($.model.status === "ready" ? $.model : $.evolve({ status: "ready" })),
    FailedTerminal: ($, { error }) => $.evolve({ status: "error", error }),
  },
  view: (h, model) => {
    const { vt, label, fontSize, className, active, visible } = h.props;
    return h.div
      .class("ghostty-surface", className)
      .attrs({ "data-license": ghosttyLicenseUrl, "data-notice": ghosttyNoticeUrl, "aria-busy": String(model.status === "waiting") })
      .onMount(
        PaintTerminal({ vt, fontSize, active, visible }).pipe(
          Mount.map((event) => (event.status === "ready" ? GhosttySurfaceMessage.ReadiedTerminal() : GhosttySurfaceMessage.FailedTerminal({ error: event.error }))),
        ),
      )
      .children(
        h.canvas
          .class("ghostty-canvas")
          .attrs({
            role: "img",
            "aria-label": `${label} · ${model.status === "ready" ? "libghostty VT output" : "terminal view"}`,
            "data-renderer": model.status === "ready" ? "libghostty-vt · WASM" : undefined,
          })
          .style({ display: model.status === "error" ? "none" : "block" }),
        model.status === "waiting" && h.span.class("ghostty-status ghostty-waiting").attr("role", "status").children("Loading terminal engine…"),
        model.status === "error" &&
          h.span.class("ghostty-status").attrs({ role: "status", title: model.error }).children("Terminal engine unavailable · plain output fallback"),
        model.status === "error" &&
          h.pre
            .class("ghostty-plain")
            .attrs({ "aria-label": `${label} · plain output fallback`, "data-renderer": "text-fallback" })
            .style({ font: `${bounded(fontSize, 7, 24)}px/1.3 "Paper Mono", monospace` })
            .children(plainText(vt)),
      );
  },
});

/** The props of a surface, with the defaults the lab's views share. */
export function surfaceProps(options: {
  readonly vt: string;
  readonly label: string;
  readonly visible: boolean;
  readonly fontSize?: number;
  readonly className?: string;
  readonly active?: boolean;
}): GhosttySurfaceProps {
  return {
    vt: options.vt,
    label: options.label,
    visible: options.visible,
    fontSize: options.fontSize ?? 10,
    className: options.className ?? "",
    active: options.active ?? true,
  };
}
