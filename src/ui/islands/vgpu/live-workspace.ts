/**
 * The browser demo (concept 05 on /concepts/vgpu, and the homepage's live
 * workspace through its frame): one glass window over the light, holding the
 * real phux client. The hosted session is an engine (`RunLiveSession`) on the
 * window: it connects the client to the canvas the view draws, fits it to the
 * screen, sets an untouched demo's table, and carries out the toolbar's
 * requests. The light refracts through the window, so `MeasureGlass` reports
 * where the window sits.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { liveSettings } from "../../../components/prototype/vgpu/runtime";
import { canAct, initialSession, isBusy, LiveSession, MAX_PANES, type Pane, type SessionState } from "../../../components/prototype/vgpu/live/session";
import { SITE, docsHref } from "../../../lib/site";
import { engineMount } from "../../engine.ts";
import { fieldProps, LightField } from "../../vgpu/light-field.ts";
import { EnvSchema, RuntimeViewSchema } from "../../vgpu/schemas.ts";
import { Wordmark } from "../../wordmark.ts";
import { InstallHook } from "./install-hook.ts";

const SUGGESTIONS = ["help", "ls", "demo glass"];
/** Room around the cell grid, so a pane's tile can reach half a cell past its text. */
const INSET = 12;

const PaneSchema = Schema.Struct({ id: Schema.String, x: Schema.Number, y: Schema.Number, cols: Schema.Number, rows: Schema.Number });
const SessionSchema = Schema.Struct({
  phase: Schema.Literals(["connecting", "live", "closed"]),
  backend: Schema.optional(Schema.String),
  cols: Schema.Number,
  rows: Schema.Number,
  panes: Schema.Array(PaneSchema),
  focused: Schema.String,
  wire: Schema.Boolean,
  awaiting: Schema.Boolean,
  error: Schema.String,
  ending: Schema.optional(Schema.Literals(["unavailable", "ended", "offline"])),
});
const CellSchema = Schema.Struct({ width: Schema.Number, height: Schema.Number });

/** A toolbar or suggestion request for the session; `seq` tells a new one from the last. */
const RequestSchema = Schema.Struct({
  seq: Schema.Number,
  action: Schema.Literals(["none", "split-vertical", "split-horizontal", "close", "run"]),
  line: Schema.String,
});
type Request = typeof RequestSchema.Type;

type SessionEvent = { readonly state: SessionState; readonly cell: { width: number; height: number } } | { readonly pulse: true };

/**
 * One hosted connection on the `.live-window` element, painting the window's
 * `canvas.live-canvas`. A pointer press or key in the window, or a request,
 * ends the demo's own setup for good.
 */
const RunLiveSession = engineMount("RunLiveSession", { args: { request: RequestSchema } }, {
  acquire: (window: HTMLElement, { request }, emit: (event: SessionEvent) => void) => {
    const screen = window.querySelector<HTMLElement>(".live-screen")!;
    const canvas = window.querySelector<HTMLCanvasElement>("canvas.live-canvas")!;
    const session = new LiveSession(undefined, canvas);
    const room = () => ({ width: screen.clientWidth - INSET * 2, height: screen.clientHeight - INSET * 2 });
    let touched = false, wasReady = false, splitTimer: ReturnType<typeof setTimeout> | undefined, splitFor = "";
    const seeded = new Set<string>();
    const touch = () => { touched = true; clearTimeout(splitTimer); };
    // An untouched demo sets its own table: an intro, then one real split. Any input ends that for good.
    const seed = (state: SessionState) => {
      const ready = canAct(state);
      // The first fit needs the font metrics the client measures while it mounts.
      if (ready && !wasReady) { const { width, height } = room(); session.fit(width, height); }
      wasReady = ready;
      if (!ready || touched || state.backend !== "edge") return;
      const fresh = state.panes.find((pane) => !seeded.has(pane.id));
      if (fresh) {
        seeded.add(fresh.id);
        const first = state.panes[0]!.id;
        session.focus(fresh.id);
        session.run(fresh.id === first ? "theme glass\nclear\ndemo glass" : "theme glass\nclear\nls");
        session.focus(first);
        return;
      }
      // A phone-width grid has no room for two readable panes.
      const key = `${state.panes.length}/${state.cols}`;
      if (state.panes.length !== 1 || state.cols < 80) { clearTimeout(splitTimer); splitFor = ""; return; }
      if (splitFor === key) return;
      splitFor = key;
      clearTimeout(splitTimer);
      splitTimer = setTimeout(() => { if (!touched) { emit({ pulse: true }); session.split("vertical"); } }, 900);
    };
    const publish = () => {
      const state = session.getSnapshot();
      emit({ state, cell: session.cell });
      seed(state);
    };
    const unsubscribe = session.subscribe(publish);
    window.addEventListener("pointerdown", touch, { capture: true });
    window.addEventListener("keydown", touch, { capture: true });
    void session.connect(SITE.demoWsUrl, room());
    const observer = new ResizeObserver(() => { const { width, height } = room(); session.fit(width, height); });
    observer.observe(screen);
    const perform = (next: Request) => {
      if (next.action === "none") return;
      touch();
      emit({ pulse: true });
      if (next.action === "split-vertical") session.split("vertical");
      else if (next.action === "split-horizontal") session.split("horizontal");
      else if (next.action === "close") session.closePane();
      else session.run(next.line);
      session.takeKeyboard();
    };
    return {
      session, perform, last: request.seq,
      stop: () => {
        clearTimeout(splitTimer); unsubscribe(); observer.disconnect();
        window.removeEventListener("pointerdown", touch, { capture: true });
        window.removeEventListener("keydown", touch, { capture: true });
        session.dispose();
      },
    };
  },
  update: (handle, { request }) => {
    if (request.seq === handle.last) return;
    handle.last = request.seq;
    handle.perform(request);
  },
  release: (handle) => handle.stop(),
});

/** Each pane is a tile under the canvas, placed from the geometry the client publishes. */
function tile(pane: Pane, cell: { width: number; height: number }) {
  return {
    left: `${(pane.x - .5) * cell.width}px`, top: `${(pane.y - .5) * cell.height}px`,
    width: `${(pane.cols + 1) * cell.width}px`, height: `${(pane.rows + 1) * cell.height}px`,
  };
}

function Icon<M>(h: Html.H<M>, path: string) {
  return h.svg
    .attrs({ width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", "stroke-width": "1.25", "stroke-linecap": "round", "aria-hidden": "true" })
    .children(h.rect.attrs({ x: "1.75", y: "2.75", width: "12.5", height: "10.5", rx: "2.25" }), h.path.attr("d", path));
}

const LiveTerminalMessage = UiSchema.TaggedEnum({
  ChangedSession: { state: SessionSchema, cell: CellSchema },
  PulsedGlass: {},
  ClickedSplit: { axis: Schema.Literals(["vertical", "horizontal"]) },
  ClickedClosePane: {},
  ClickedSuggestion: { line: Schema.String },
  ClickedRetry: {},
});
const LiveTerminalEvents = UiSchema.TaggedEnum({ RequestedRetry: {}, Pulsed: {} });

const LiveTerminalDef = Html.component({
  name: "LiveTerminal",
  props: Schema.Struct({ attempt: Schema.Number, canShare: Schema.Boolean }),
  model: Schema.Struct({ session: SessionSchema, cell: CellSchema, request: RequestSchema }),
  message: LiveTerminalMessage,
  events: LiveTerminalEvents,
});

const ask = (request: Request, action: Request["action"], line = "") => ({ seq: request.seq + 1, action, line });

const LiveTerminal = LiveTerminalDef.make({
  init: () => ({ session: initialSession, cell: { width: 0, height: 0 }, request: { seq: 0, action: "none" as const, line: "" } }),
  update: {
    ChangedSession: ($, { state, cell }) => $.evolve({ session: state, cell }),
    PulsedGlass: ($) => $.emit(LiveTerminalEvents.Pulsed()),
    ClickedSplit: ($, { axis }) => $.evolve({ request: ask($.model.request, axis === "vertical" ? "split-vertical" : "split-horizontal") }),
    ClickedClosePane: ($) => $.evolve({ request: ask($.model.request, "close") }),
    ClickedSuggestion: ($, { line }) => $.evolve({ request: ask($.model.request, "run", line) }),
    ClickedRetry: ($) => $.emit(LiveTerminalEvents.RequestedRetry()),
  },
  view: (h, model) => {
    const state = model.session as SessionState;
    const ready = canAct(state), busy = isBusy(state), count = state.panes.length;
    const closed = state.phase === "closed";
    return h.div
      .class("live-window")
      .attrs({ "data-phase": state.phase, "data-busy": String(busy) })
      .onMount(
        RunLiveSession({ request: model.request }).pipe(
          Mount.map((event) => ("pulse" in event ? LiveTerminalMessage.PulsedGlass() : LiveTerminalMessage.ChangedSession({ state: event.state, cell: event.cell }))),
        ),
      )
      .children(
        h.header.class("live-bar").children(
          h.p.class("live-title").children(
            h.i.attr("aria-hidden", "true"),
            h.b.children(Wordmark(h)),
            h.span.children(state.phase === "live" ? state.backend === "native" ? "Linux shell" : "demo shell" : closed ? endingLabel(state) : "connecting"),
          ),
          h.nav.class("live-tools").attr("aria-label", "Panes").children(
            h.span.class("live-count").attr("aria-live", "polite").children(count > 1 ? `${count} panes` : ""),
            h.button.attrs({ type: "button", title: "Split right (Ctrl+A %)", "aria-label": "Split right" }).disabled(!ready || count >= MAX_PANES)
              .on("click", LiveTerminalMessage.ClickedSplit({ axis: "vertical" })).children(Icon(h, "M8 2.75v10.5")),
            h.button.attrs({ type: "button", title: 'Split down (Ctrl+A ")', "aria-label": "Split down" }).disabled(!ready || count >= MAX_PANES)
              .on("click", LiveTerminalMessage.ClickedSplit({ axis: "horizontal" })).children(Icon(h, "M1.75 8h12.5")),
            h.button.attrs({ type: "button", title: "Close pane (Ctrl+A x)", "aria-label": "Close pane" }).disabled(!ready || count < 2)
              .on("click", LiveTerminalMessage.ClickedClosePane()).children(Icon(h, "m6.25 6.25 3.5 3.5m0-3.5-3.5 3.5")),
          ),
        ),
        h.div.class("live-screen").children(
          h.div.class("live-grid").attr("data-panes", String(count)).children(
            h.canvas.id(`phux-live-${h.props.attempt + 1}`).class("live-canvas").attrs({ tabindex: "0", "aria-label": "Live phux terminal. Click a pane and type." }),
            state.phase === "live" &&
              state.panes.map((pane) =>
                h.i.key(pane.id).class("live-tile").attrs({
                  "data-pane-id": pane.id,
                  "data-focused": String(pane.id === state.focused),
                  "data-left": String(pane.x > 0),
                  "data-top": String(pane.y > 0),
                }).style(tile(pane, model.cell)),
              ),
          ),
          !(state.phase === "live" && count) &&
            h.div.class("live-status").attr("role", "status").children(
              h.p.children(closed ? state.error : "Opening a shell…"),
              closed && state.ending === "unavailable" &&
                h.a.attr("href", docsHref("/installation")).children("Install phux to run it yourself"),
              closed && state.ending !== "unavailable" &&
                h.button
                  .attr("type", "button")
                  .on("click", LiveTerminalMessage.ClickedRetry())
                  .children(state.ending === "ended" ? "Start a fresh shell" : "Try again"),
            ),
        ),
        h.footer.class("live-foot").children(
          h.span.children("Try"),
          SUGGESTIONS.map((line) => h.button.key(line).attr("type", "button").disabled(!ready).on("click", LiveTerminalMessage.ClickedSuggestion({ line })).children(line)),
          h.kbd.attr("title", 'The multiplexer prefix: Ctrl+A, then % or " to split, o for the next pane, x to close').children("Ctrl+A"),
        ),
        InstallHook(h, { props: { canShare: h.props.canShare } }),
      );
  },
});

/** The title bar's word for a closed session: only a shell that ended says "ended". */
function endingLabel(state: SessionState): string {
  if (state.ending === "unavailable") return "unavailable";
  return state.ending === "ended" ? "ended" : "offline";
}

type Rect = readonly [number, number, number, number];

/** Reports where the `.live-window` sits in the stage, as the glass rect the light refracts through. */
const MeasureGlass = engineMount("MeasureGlass", { args: { attempt: Schema.Number } }, {
  acquire: (root: HTMLElement, _, emit: (rect: Rect) => void) => {
    const observer = new ResizeObserver(() => measure());
    const measure = () => {
      const pane = root.querySelector<HTMLElement>(".live-window");
      const a = root.getBoundingClientRect();
      if (!pane || !a.width || !a.height) return;
      const b = pane.getBoundingClientRect();
      emit([(b.x - a.x + b.width / 2) / a.width, (b.y - a.y + b.height / 2) / a.height, b.width / a.width, b.height / a.height]);
    };
    const watch = () => {
      observer.disconnect();
      observer.observe(root);
      const pane = root.querySelector(".live-window");
      if (pane) observer.observe(pane);
      measure();
    };
    watch();
    return { watch, observer };
  },
  // A fresh shell is a new window to watch.
  update: (handle) => handle.watch(),
  release: (handle) => handle.observer.disconnect(),
});

const LiveWorkspaceMessage = UiSchema.TaggedEnum({
  MeasuredGlass: { rect: Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number]) },
  PulsedTerminal: {},
  RequestedRetryTerminal: {},
});

const LiveWorkspaceDef = Html.component({
  name: "LiveWorkspace",
  props: Schema.Struct({ runtime: RuntimeViewSchema, env: EnvSchema, canShare: Schema.Boolean }),
  model: Schema.Struct({
    attempt: Schema.Number,
    rects: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number])),
    pulses: Schema.Number,
  }),
  message: LiveWorkspaceMessage,
});

export const LiveWorkspace = LiveWorkspaceDef.make({
  init: () => ({ attempt: 0, rects: [], pulses: 0 }),
  update: {
    MeasuredGlass: ($, { rect }) => $.evolve({ rects: [rect] }),
    PulsedTerminal: ($) => $.evolve({ pulses: (n) => n + 1 }),
    RequestedRetryTerminal: ($) => $.evolve({ attempt: (n) => n + 1 }),
  },
  view: (h, model) =>
    h.section
      .class("vibe-stage live-stage")
      .attr("aria-label", "phux browser demo")
      .onMount(MeasureGlass({ attempt: model.attempt }).pipe(Mount.map((rect) => LiveWorkspaceMessage.MeasuredGlass({ rect }))))
      .children(
        h.div.class("vibe-universe").children(
          LightField(h, {
            props: fieldProps({
              variant: 1,
              settings: liveSettings(h.props.runtime.state),
              ambient: true,
              pointer: "stage",
              glass: { rects: model.rects.map((rect) => [...rect]), pulse: model.pulses },
              ...h.props.env,
            }),
          }),
        ),
        h.div.class("vibe-shade"),
        LiveTerminal(h, {
          key: String(model.attempt),
          props: { attempt: model.attempt, canShare: h.props.canShare },
          onEmit: { RequestedRetry: () => LiveWorkspaceMessage.RequestedRetryTerminal(), Pulsed: () => LiveWorkspaceMessage.PulsedTerminal() },
        }),
      ),
});
