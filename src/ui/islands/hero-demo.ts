/**
 * The landing's "How your workspace stays connected" section: the scripted
 * tour (src/ui/terminal/tour.ts) and the live demo dialog around the hosted
 * terminal (src/ui/terminal/phux-terminal.ts).
 *
 * Any `[data-demo-launch]` link on the page opens the dialog; without
 * JavaScript it falls through to the standalone shell at its href. The
 * terminal client is its own chunk: it loads on intent (pointer or focus on
 * the tour's entry) or on launch, never with the page. A native sign-in that
 * returns to the landing (AuthReturn.astro) reopens the dialog on Linux.
 */
import { Command, Component, Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { SITE } from "../../lib/site.ts";
import { engineMount } from "../engine.ts";
import { PairPanel } from "../terminal/pair-panel.ts";
import { SessionPairSchema } from "../terminal/session.ts";
import { Tour } from "../terminal/tour.ts";
import "../terminal/HeroDemo.css";

const DemoMode = Schema.Literals(["demo", "native"]);
type DemoMode = typeof DemoMode.Type;

/**
 * The hosted terminal, from a chunk of its own. Destructured at the import so
 * the bundler hands over the one export instead of building a namespace
 * object, whose helper would otherwise drag a shared chunk (the docs search
 * client) onto every terminal page.
 */
const loadTerminal = async () => {
  const { PhuxTerminal } = await import("../terminal/phux-terminal.lazy.ts");
  return PhuxTerminal;
};

const PhuxTerminal = Component.lazy("PhuxTerminal", loadTerminal);

export const HeroDemoProps = Schema.Struct({ wsUrl: Schema.String });
export type HeroDemoProps = typeof HeroDemoProps.Type;

const HeroDemoMessage = UiSchema.TaggedEnum({
  StartedLaunchWatch: { origin: Schema.String, authReturned: Schema.Boolean, authError: Schema.String },
  ClickedDemoLaunch: {},
  ShowedDemoIntent: {},
  ClickedRetryDownload: {},
  CompletedLoadTerminal: { ok: Schema.Boolean },
  ClickedMode: { mode: DemoMode },
  ClickedClose: {},
  CancelledDialog: {},
  ClosedDialog: {},
  UpdatedTerminalSession: { pair: Schema.NullOr(SessionPairSchema) },
});

/** Loads the terminal client's chunk; the WASM loads only when a session mounts. */
export class LoadTerminal extends Command.Service<LoadTerminal>()("hero/LoadTerminal", {
  args: {},
  success: HeroDemoMessage,
}) {}

export const heroDemoBrowserLayer = LoadTerminal.toLayer(() =>
  Effect.promise(() =>
    loadTerminal().then(
      () => HeroDemoMessage.CompletedLoadTerminal({ ok: true }),
      () => HeroDemoMessage.CompletedLoadTerminal({ ok: false }),
    ),
  ),
);

export const heroDemoServerLayer = LoadTerminal.toLayer(() => Effect.never);

type LaunchEvent =
  | { readonly type: "started"; readonly origin: string; readonly authReturned: boolean; readonly authError: string }
  | { readonly type: "launch" };

type LaunchWatch = {
  readonly listen: (event: MouseEvent) => void;
  open: boolean;
  opener: HTMLElement | null;
  overflow: string;
};

/**
 * The page side of the dialog: `[data-demo-launch]` clicks anywhere on the
 * page, the OAuth return AuthReturn.astro leaves on <html>, the page scroll
 * lock while the dialog is open, and focus back to the control that opened it.
 */
const WatchDemoLaunch = engineMount("WatchDemoLaunch", { args: { open: Schema.Boolean } }, {
  acquire: (_node: HTMLElement, { open }, emit: (event: LaunchEvent) => void) => {
    const root = document.documentElement.dataset;
    const result = root.nativeAuthResult;
    const authError =
      result === "error"
        ? (root.nativeAuthError ?? "Sign-in did not finish. Try a provider again below, or choose the edge tour.")
        : "";
    delete root.nativeAuthResult;
    delete root.nativeAuthError;
    const watch: LaunchWatch = {
      open: false,
      opener: null,
      overflow: "",
      listen: (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target?.closest("[data-demo-launch]")) return;
        event.preventDefault();
        watch.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        emit({ type: "launch" });
      },
    };
    document.addEventListener("click", watch.listen);
    holdPage(watch, open);
    emit({ type: "started", origin: window.location.origin, authReturned: Boolean(result), authError });
    return watch;
  },
  update: (watch, { open }) => holdPage(watch, open),
  release: (watch) => {
    document.removeEventListener("click", watch.listen);
    holdPage(watch, false);
  },
});

function holdPage(watch: LaunchWatch, open: boolean) {
  if (open === watch.open) return;
  watch.open = open;
  if (open) {
    watch.overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return;
  }
  document.body.style.overflow = watch.overflow;
  watch.opener?.focus({ preventScroll: true });
  watch.opener = null;
}

const HeroDemoModel = Schema.Struct({
  open: Schema.Boolean,
  mode: DemoMode,
  terminal: Schema.Literals(["idle", "loading", "loaded", "failed"]),
  authError: Schema.String,
  pair: Schema.NullOr(SessionPairSchema),
  origin: Schema.String,
});

type HeroDemoModel = typeof HeroDemoModel.Type;
type HeroDemoMessage = typeof HeroDemoMessage.Type;

const TITLE_ID = "hero-demo-title";
const DESCRIPTION_ID = "hero-demo-description";

function HeroTerminalActions<M>(h: Html.H<M>, mode: DemoMode, changeMode: (mode: DemoMode) => M, close: M) {
  return [
    h.div
      .class("mux-mode-row")
      .attrs({ role: "group", "aria-label": "Terminal runtime" })
      .children(
        h.button
          .attrs({ type: "button", "aria-pressed": String(mode === "demo") })
          .on("click", changeMode("demo"))
          .children("Demo"),
        h.button
          .attrs({ type: "button", "aria-pressed": String(mode === "native") })
          .on("click", changeMode("native"))
          .children("Linux shell"),
      ),
    h.button
      .class("mux-close")
      .attrs({ type: "button", "aria-label": "Close live terminal" })
      .on("click", close)
      .children(h.span.attr("aria-hidden", "true").children("×")),
  ];
}

function TerminalDownload<M>(h: Html.H<M>, failed: boolean, retry: M) {
  return h.div
    .class("mux-loading")
    .attr("role", "status")
    .children(
      failed
        ? [
            h.p.children("The terminal client could not download."),
            h.button.attr("type", "button").on("click", retry).children("Retry download"),
          ]
        : "Loading the terminal client…",
    );
}

const HeroDemoNoDeps = Html.component({
  name: "HeroDemo",
  props: HeroDemoProps,
  model: HeroDemoModel,
  message: HeroDemoMessage,
}).make({
  init: () => ({ open: false, mode: "demo" as const, terminal: "idle" as const, authError: "", pair: null, origin: "" }),
  update: ($, message) => {
    // Starts the client's download unless it is loading or loaded.
    const load = <R>(from: Component.Step<HeroDemoModel, HeroDemoMessage, never, R>) =>
      from.model.terminal === "idle" || from.model.terminal === "failed"
        ? from.evolve({ terminal: "loading" }).run(LoadTerminal.make({}))
        : from;
    return HeroDemoMessage.match(message, {
      StartedLaunchWatch: ({ origin, authReturned, authError }) => {
        const started = $.evolve({ origin });
        return authReturned ? load(started.evolve({ authError, mode: "native", open: true })) : started;
      },
      ClickedDemoLaunch: () => load($.evolve({ pair: null, mode: "demo", open: true })),
      ShowedDemoIntent: () => load($),
      ClickedRetryDownload: () => load($),
      CompletedLoadTerminal: ({ ok }) => $.evolve({ terminal: ok ? "loaded" : "failed" }),
      ClickedMode: ({ mode }) => (mode === $.model.mode ? $.model : $.evolve({ authError: "", pair: null, mode })),
      ClickedClose: () => $.evolve({ open: false }),
      CancelledDialog: () => $.evolve({ open: false }),
      // A close the Model did not ask for (the browser's) is a dismissal too.
      ClosedDialog: () => ($.model.open ? $.evolve({ open: false }) : $.model),
      UpdatedTerminalSession: ({ pair }) => $.evolve({ pair }),
    });
  },
  view: (h, model) => {
    const actions = HeroTerminalActions(
      h,
      model.mode,
      (mode) => HeroDemoMessage.ClickedMode({ mode }),
      HeroDemoMessage.ClickedClose(),
    );
    return h.div
      .class("hero-demo-live")
      .onMount(
        WatchDemoLaunch({ open: model.open }).pipe(
          Mount.map((event) =>
            event.type === "launch"
              ? HeroDemoMessage.ClickedDemoLaunch()
              : HeroDemoMessage.StartedLaunchWatch({
                  origin: event.origin,
                  authReturned: event.authReturned,
                  authError: event.authError,
                }),
          ),
        ),
      )
      .children(
        Tour(h, {
          props: { suspended: model.open },
          onEmit: { ShowedDemoIntent: () => HeroDemoMessage.ShowedDemoIntent() },
        }),
        h.dialog
          .class("mux-dialog terminal-surface")
          .attrs({ "aria-labelledby": TITLE_ID, "aria-describedby": DESCRIPTION_ID })
          .modal(model.open)
          .on("cancel", HeroDemoMessage.CancelledDialog())
          .on("close", HeroDemoMessage.ClosedDialog())
          .children(
            h.h2.class("mux-sr-only").id(TITLE_ID).children(`${SITE.name} terminal`),
            model.terminal !== "loaded" && h.header.class("mux-dialog-head").children(actions),
            model.authError && h.p.class("mux-dialog-description").attr("role", "alert").children(model.authError),
            h.p
              .class("mux-sr-only")
              .id(DESCRIPTION_ID)
              .children(
                model.mode === "demo"
                  ? [
                      "A limited demo shell, no sign-in. Try ",
                      h.code.children("help"),
                      " or ",
                      h.code.children("demo"),
                      ", then split a pane.",
                    ]
                  : "A disposable Linux shell. Sign-in required; limited capacity with an edge fallback.",
              ),
            model.open &&
              (model.terminal === "loaded"
                ? PhuxTerminal(h, {
                    key: model.mode,
                    props: {
                      wsUrl: h.props.wsUrl,
                      mode: model.mode,
                      cols: 110,
                      rows: 32,
                      poster: "",
                      posterAlt: `${SITE.name} session`,
                      autoStart: true,
                      focusOnStart: true,
                      statusParentOrigin: "",
                      hasActions: true,
                    },
                    onEmit: { UpdatedSession: ({ pair }) => HeroDemoMessage.UpdatedTerminalSession({ pair }) },
                    slots: { actions },
                    fallback: () => TerminalDownload(h, false, HeroDemoMessage.ClickedRetryDownload()),
                  })
                : TerminalDownload(h, model.terminal === "failed", HeroDemoMessage.ClickedRetryDownload())),
            model.open &&
              model.pair &&
              PairPanel(h, { key: model.pair.code, props: { wsUrl: h.props.wsUrl, origin: model.origin, pair: model.pair } }),
          ),
      );
  },
});

export const HeroDemo = HeroDemoNoDeps;
