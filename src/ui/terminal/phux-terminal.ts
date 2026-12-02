/**
 * The hosted phux terminal as an Effect UI component: the chrome
 * (src/ui/terminal/chrome.ts) around a live session of the real phux-web
 * client (src/components/terminal/core.ts, the wire codec and libghostty-vt).
 *
 * Each launch is one element: the canvas host is keyed by the attempt and
 * carries the `RunTerminal` engine mount, so a launch starts the client and
 * removing the element (release, a new attempt, the island stopping) closes
 * its WebSocket and frees the WASM session. Pane and key controls reach the
 * running client as requests in the mount's args; the engine reports the
 * session envelope, panes, readiness and the end of the session as messages.
 *
 * Sign-in (native mode) is Commands over `/auth/session` and `/auth/logout`;
 * the page's OAuth return and a popup's completion message arrive through the
 * root's `WatchAuth` mount. A page in an iframe (src/pages/embed.astro) tells
 * its allowed parent the status, the session and why it closed, hands it the
 * keyboard back on the release chord, and focuses the live terminal when the
 * parent engages the frame (the screen's `WatchEmbedParent` mount).
 */
import { Component, Mount, Subscription } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Stream } from "effect";
import { THUMB_KEYS } from "../../components/terminal/core.ts";
import type { EmbedStatus } from "../../components/terminal/embed-status.ts";
import { BeginSignIn, NotifyEmbedParent, phuxTerminalBrowserLayer, ReadIdentity, SignOut, WarmTerminal, WatchAuth, WatchEmbedParent, type AuthWatchEvent, type EmbedNotice } from "./browser.ts";
import {
  formatTime,
  PaneControls,
  SessionControls,
  TerminalHeader,
  TerminalInfo,
  TerminalOverlay,
  type AuthProvider,
  type LaunchMode,
} from "./chrome.ts";
import { RunTerminal, type EngineEvent } from "./run-terminal.ts";
import {
  closeCopy,
  errorCopy,
  fallbackCopy,
  KEPT_REQUESTS,
  NOT_READY,
  PhuxTerminalEvents,
  PhuxTerminalMessage,
  PhuxTerminalModel,
  PhuxTerminalProps,
  type ClientRequest,
  type CloseCategory,
  type ErrorCategory,
  type Mode,
} from "./schema.ts";

export { phuxTerminalProps, PhuxTerminalProps } from "./schema.ts";
export { phuxTerminalBrowserLayer } from "./browser.ts";

// ---------------------------------------------------------------------------
// The component
// ---------------------------------------------------------------------------

const PhuxTerminalDef = Html.component({
  name: "PhuxTerminal",
  props: PhuxTerminalProps,
  model: PhuxTerminalModel,
  message: PhuxTerminalMessage,
  events: PhuxTerminalEvents,
  slots: ["actions"],
});

type TerminalStep<R> = Component.Step<PhuxTerminalModel, PhuxTerminalMessage, typeof PhuxTerminalEvents.Type, R>;

const emptyPanes = { count: 1, focused: "", pending: false };

function engineMessage(event: EngineEvent): PhuxTerminalMessage {
  switch (event.type) {
    case "session":
      return PhuxTerminalMessage.ReceivedSession({ session: event.session });
    case "ended":
      return PhuxTerminalMessage.EndedSession(
        event.event.type === "close"
          ? { kind: "close", category: event.event.category, code: event.event.code, wasClean: event.event.wasClean }
          : { kind: "error", category: event.event.category, code: 0, wasClean: false },
      );
    case "panes":
      return PhuxTerminalMessage.ChangedPanes(event);
    case "modifiers":
      return PhuxTerminalMessage.ChangedModifiers({ ctrl: event.ctrl });
    case "pane-failed":
      return PhuxTerminalMessage.FailedPaneAction({ error: event.error });
    case "ready":
      return PhuxTerminalMessage.BecameReady({ startupMs: event.startupMs });
    case "failed":
      return PhuxTerminalMessage.FailedLaunch();
  }
}

const authMessage = (event: AuthWatchEvent): PhuxTerminalMessage =>
  event.type === "started"
    ? PhuxTerminalMessage.StartedAuthWatch({ authError: event.authError })
    : PhuxTerminalMessage.ReceivedAuthCompletion({ result: event.result, error: event.error });

/** The component without its browser Commands, for a test that provides its own. */
export const PhuxTerminalNoDeps = PhuxTerminalDef.make({
  init: ($) => ({
    phase: $.props.mode === "native" ? "checking" : "idle",
    identity: null,
    session: null,
    secondsLeft: null,
    startupMs: null,
    message: "",
    panes: emptyPanes,
    paneError: "",
    ctrlHeld: false,
    authMessage: "",
    attempt: 0,
    attemptMode: $.props.mode,
    running: false,
    requests: [],
    seq: 0,
  }),
  update: ($, message) => {
    const notify = (notice: typeof EmbedNotice.Type) => NotifyEmbedParent.make({ origin: $.props.statusParentOrigin, notice });
    const signal = (status: EmbedStatus) => notify({ kind: "status", status });
    const launch = <R>(from: TerminalStep<R>, mode: Mode) => {
      if (!$.props.wsUrl || from.model.running) return from;
      return from.evolve({
        attempt: (attempt) => attempt + 1,
        attemptMode: mode,
        running: true,
        session: null,
        secondsLeft: null,
        startupMs: null,
        message: "",
        panes: emptyPanes,
        paneError: "",
        ctrlHeld: false,
        phase: "connecting",
      }).run(signal("loading"));
    };
    /** The client stopped: hosts retire its pairing link. */
    const stopped = () => $.emit(PhuxTerminalEvents.UpdatedSession({ pair: null }));
    // Controls exist only while live; a request with no running client is dropped.
    const accepting = $.model.running && $.model.phase === "live";
    const request = (next: (seq: number) => ClientRequest) => {
      const seq = $.model.seq + 1;
      return $.evolve({ seq, requests: (requests) => [...requests, next(seq)].slice(-KEPT_REQUESTS) });
    };
    const release = () =>
      stopped()
        .evolve({
          attempt: 0,
          running: false,
          session: null,
          secondsLeft: null,
          startupMs: null,
          phase: $.props.mode === "native" && !$.model.identity ? "unlock" : "idle",
        })
        .run(signal("closed"));
    return PhuxTerminalMessage.match(message, {
      StartedAuthWatch: ({ authError }) => {
        const model = authError === null ? $ : $.evolve({ authMessage: authError });
        if (!$.props.wsUrl) return model.evolve({ phase: "idle" });
        if ($.props.mode !== "native") return $.props.autoStart ? launch(model, $.props.mode) : model;
        return model.run(ReadIdentity.make({ purpose: "start" }));
      },
      CompletedReadIdentity: ({ identity, purpose }) => {
        if (purpose === "start") {
          if (identity && $.props.autoStart) return launch($.evolve({ identity }), $.props.mode);
          const next = $.evolve({ identity, phase: identity ? "idle" : "unlock" });
          return identity ? next : next.run(signal("unlock"));
        }
        if (!identity)
          return $.evolve({
            authMessage:
              "Sign-in completed, but this embedded shell could not read your session. Open the standalone shell to continue.",
          });
        const signedIn = $.evolve({ identity });
        return $.model.running ? signedIn : launch(signedIn, "native");
      },
      ReceivedAuthCompletion: ({ result, error }) => {
        if ($.props.mode !== "native") return $.model;
        if (result === "error") return $.evolve({ authMessage: error ?? "Sign-in did not finish. Please try again." });
        if (result !== "success") return $.model;
        return $.evolve({ authMessage: "" }).run(ReadIdentity.make({ purpose: "auth" }));
      },
      ClickedLaunch: ({ mode }) => launch($, mode ?? $.props.mode),
      ShowedLaunchIntent: () => $.run(WarmTerminal.make({})),
      ClickedRelease: () => release(),
      ClickedSignOut: () => release().run(SignOut.make({})),
      SucceededSignOut: () => $.evolve({ identity: null, phase: "unlock" }),
      FailedSignOut: () =>
        $.evolve({ message: "Sign out did not complete. Please check your connection and try again.", phase: "error" }),
      ClickedSignIn: ({ provider }) => $.evolve({ authMessage: "" }).run(BeginSignIn.make({ provider })),
      CompletedBeginSignIn: ({ blocked }) =>
        blocked
          ? $.evolve({
              authMessage: "The sign-in window was blocked. Allow popups, or open the standalone shell to sign in.",
            })
          : $.model,
      ClickedPaneAction: ({ action }) =>
        accepting ? request((seq) => ({ seq, kind: "pane", action })).evolve({ paneError: "" }) : $.model,
      ClickedThumbKey: ({ key }) => (accepting ? request((seq) => ({ seq, kind: "key", key })) : $.model),
      ClickedCtrl: () => (accepting ? request((seq) => ({ seq, kind: "ctrl", held: !$.model.ctrlHeld })) : $.model),
      ReceivedSession: ({ session }) =>
        $.evolve({ session })
          .emit(PhuxTerminalEvents.UpdatedSession({ pair: session.pair ?? null }))
          .run(notify({ kind: "session", session })),
      EndedSession: ({ kind, category, code, wasClean }) => {
        const ended = stopped()
          .evolve({
            running: false,
            session: null,
            secondsLeft: null,
            phase: kind === "error" ? "error" : "closed",
            message:
              kind === "error"
                ? errorCopy[category as typeof ErrorCategory.Type]
                : closeCopy[category as typeof CloseCategory.Type],
          })
          .run(signal(kind === "error" ? "error" : "closed"));
        return kind === "close" ? ended.run(notify({ kind: "close", code, category, wasClean })) : ended;
      },
      ChangedPanes: ({ count, focused, pending, error }) =>
        $.evolve({ panes: { count, focused, pending }, paneError: error }),
      ChangedModifiers: ({ ctrl }) => $.evolve({ ctrlHeld: ctrl }),
      FailedPaneAction: ({ error }) => $.evolve({ paneError: error }),
      BecameReady: ({ startupMs }) => $.evolve({ startupMs, phase: "live" }).run(signal("live")),
      FailedLaunch: () =>
        stopped()
          .evolve({ running: false, session: null, secondsLeft: null, message: NOT_READY, phase: "error" })
          .run(signal("error")),
      TickedClock: ({ now }) =>
        $.model.session
          ? $.evolve({ secondsLeft: Math.max(0, Math.ceil(($.model.session.expiresAt - now) / 1000)) })
          : $.model,
    });
  },
  view: (h, model) => {
    const native = h.props.mode === "native";
    const running = model.phase === "live" || model.phase === "connecting";
    const live = model.phase === "live";
    const send = PhuxTerminalMessage;
    return h.div
      .class(`pterm terminal-surface${native ? " pterm-native" : ""}`)
      .attr("data-status", model.phase)
      .onMount(WatchAuth({}).pipe(Mount.map(authMessage)))
      .children(
        TerminalHeader(h, {
          phase: model.phase,
          backend: model.session?.backend,
          timeLeft: model.secondsLeft === null ? null : formatTime(model.secondsLeft),
          hasActions: h.props.hasActions,
          configured: h.props.wsUrl !== "",
          children: [
            TerminalInfo(h, {
              native,
              backend: model.session?.backend,
              identity: model.identity,
              startupMs: model.startupMs,
              live,
              focused: model.panes.focused,
              children: [
                SessionControls(h, {
                  phase: model.phase,
                  identity: model.identity,
                  release: send.ClickedRelease(),
                  logout: send.ClickedSignOut(),
                }),
              ],
            }),
            h.slots.actions,
          ],
        }),
        h.div
          .class("pterm-screen")
          .onMount(WatchEmbedParent({ origin: h.props.statusParentOrigin, live }))
          .style({ minHeight: `calc(clamp(160px, 55svh, ${Math.max(10, h.props.rows) * 16}px) + 16px)` })
          .children(
            h.props.poster !== "" &&
              !running &&
              h.img.class("pterm-poster").attrs({
                src: h.props.poster,
                width: String(h.props.cols * 8),
                height: String(h.props.rows * 16),
                alt: h.props.posterAlt,
                decoding: "async",
              }),
            model.attempt === 0
              ? h.div.key("canvas-idle").class("pterm-canvas-host")
              : h.div
                  .key(`canvas-${model.attempt}`)
                  .class("pterm-canvas-host")
                  .onMount(
                    RunTerminal({
                      wsUrl: h.props.wsUrl,
                      mode: model.attemptMode,
                      cols: h.props.cols,
                      rows: h.props.rows,
                      focusOnReady: !h.props.autoStart || h.props.focusOnStart,
                      live,
                      requests: model.requests,
                    }).pipe(Mount.map(engineMessage)),
                  ),
            TerminalOverlay(h, {
              phase: model.phase,
              native,
              configured: h.props.wsUrl !== "",
              authMessage: model.authMessage,
              message: model.message,
              warm: send.ShowedLaunchIntent(),
              launch: (mode: LaunchMode | undefined) => send.ClickedLaunch({ mode: mode ?? null }),
              beginAuth: (provider: AuthProvider) => send.ClickedSignIn({ provider }),
              release: send.ClickedRelease(),
            }),
          ),
        live &&
          h.div
            .class("pterm-keys")
            .attrs({ role: "toolbar", "aria-label": "Terminal keys" })
            // Keys never take focus, so the phone keyboard stays up.
            .on("pointerdown", () => undefined, { preventDefault: "always" })
            .on("mousedown", () => undefined, { preventDefault: "always" })
            .children(
              THUMB_KEYS.slice(0, 2).map(({ key, label }) => ThumbButton(h, key, label, send.ClickedThumbKey({ key }))),
              h.button
                .key("Ctrl")
                .attrs({ type: "button", tabindex: "-1", "aria-pressed": model.ctrlHeld ? "true" : "false" })
                .on("click", send.ClickedCtrl())
                .children("Ctrl"),
              THUMB_KEYS.slice(2).map((thumb) =>
                ThumbButton(h, thumb.key, thumb.label, send.ClickedThumbKey({ key: thumb.key }), "name" in thumb ? thumb.name : undefined),
              ),
            ),
        live &&
          PaneControls(h, {
            panes: model.panes,
            error: model.paneError,
            splitVertical: send.ClickedPaneAction({ action: "split-vertical" }),
            splitHorizontal: send.ClickedPaneAction({ action: "split-horizontal" }),
            nextPane: send.ClickedPaneAction({ action: "next" }),
            closePane: send.ClickedPaneAction({ action: "close" }),
          }),
        model.session?.fallbackReason &&
          h.p.class("pterm-fallback").attr("role", "status").children(fallbackCopy[model.session.fallbackReason]),
      );
  },
  subscriptions: ({ model }) => [
    model.session !== null &&
      Subscription.make("SessionClock", [model.session.expiresAt], () =>
        Stream.tick("1 second").pipe(Stream.map(() => PhuxTerminalMessage.TickedClock({ now: Date.now() }))),
      ),
  ],
});

function ThumbButton<M>(h: Html.H<M>, key: string, label: string, message: M, name?: string) {
  return h.button
    .key(key)
    .attrs({ type: "button", tabindex: "-1", "aria-label": name })
    .on("click", message)
    .children(label);
}

/** The terminal with its browser Commands. */
export const PhuxTerminal = PhuxTerminalNoDeps.pipe(Component.provide(phuxTerminalBrowserLayer));

export type { PhuxTerminalModel };

