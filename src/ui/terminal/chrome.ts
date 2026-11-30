/**
 * The hosted terminal's chrome as Effect UI view functions: the header, the
 * state panel over the screen, the pane toolbar, the session controls and the
 * Info inspector. They are pure functions of `h` and the terminal's state;
 * the caller (src/ui/terminal/phux-terminal.ts) passes the message each
 * control sends.
 */
import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import type { SessionBackend } from "../../components/terminal/core.ts";
import { engineMount } from "../engine.ts";
import { Wordmark } from "../wordmark.ts";

export type TerminalPhase = "idle" | "checking" | "unlock" | "connecting" | "live" | "closed" | "error";
export type LaunchMode = "demo" | "native";
export type AuthProvider = "github" | "google";

const phaseLabels: Record<TerminalPhase, string> = {
  idle: "Ready",
  checking: "Checking access…",
  unlock: "Sign in",
  connecting: "Connecting…",
  live: "Connected",
  closed: "Session ended",
  error: "Connection issue",
};

export type PaneView = { readonly count: number; readonly focused: string; readonly pending: boolean };
export type IdentityView = { readonly provider: string; readonly display: string };

export function TerminalHeader<M, C extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly phase: TerminalPhase;
    readonly backend?: SessionBackend | undefined;
    readonly timeLeft: string | null;
    /** Host actions (the hero's runtime switch) replace the backend label. */
    readonly hasActions?: boolean | undefined;
    /** False when the site has no demo endpoint: idle then reads "Unavailable", not "Ready". */
    readonly configured?: boolean | undefined;
    readonly children?: C | undefined;
  },
) {
  return h.header
    .class("pterm-head")
    .children(
      h.span.class("pterm-mark").children(Wordmark(h)),
      h.span
        .class("pterm-state")
        .attr("aria-live", "polite")
        .children(options.configured === false && options.phase === "idle" ? "Unavailable" : phaseLabels[options.phase]),
      h.span.class("pterm-head-spacer"),
      !options.hasActions && options.backend && h.span.children(options.backend === "native" ? "Linux" : "Demo"),
      options.timeLeft !== null && h.span.class("pterm-timer").attr("title", "Session time remaining").children(options.timeLeft),
    )
    .children(options.children ?? []);
}

export type OverlayMessages<M> = {
  /** Warm the terminal client on intent (pointer or focus on a launch control). */
  readonly warm: M;
  readonly launch: (mode: LaunchMode | undefined) => M;
  readonly beginAuth: (provider: AuthProvider) => M;
  readonly release: M;
};

export type OverlayOptions<M> = OverlayMessages<M> & {
  readonly phase: TerminalPhase;
  readonly native: boolean;
  readonly configured: boolean;
  readonly authMessage: string;
  readonly message: string;
};

function LaunchControls<M>(h: Html.H<M>, o: OverlayOptions<M>) {
  return h.div
    .class("pterm-actions")
    .children(
      h.button
        .class("pterm-launch")
        .on("mouseenter", o.warm)
        .on("focus", o.warm)
        .on("click", o.launch(undefined))
        .children(o.native ? "Launch native Linux shell" : "Launch edge WASM shell"),
      o.native &&
        h.button
          .class("is-quiet")
          .on("mouseenter", o.warm)
          .on("focus", o.warm)
          .on("click", o.launch("demo"))
          .children("Use instant edge shell"),
    );
}

function UnlockPanel<M>(h: Html.H<M>, o: OverlayOptions<M>) {
  return h.div
    .class("pterm-unlock")
    .children(
      h.h2.children("A Linux shell, right here."),
      h.p.children("Sign in for five minutes of Linux. Files are temporary; network is blocked."),
      o.authMessage && h.p.class("pterm-auth-error").attr("role", "alert").children(o.authMessage),
      o.authMessage &&
        h.a
          .class("pterm-standalone")
          .attrs({ href: "/embed", target: "_blank", rel: "noopener noreferrer" })
          .children("Open standalone shell ↗"),
      h.div
        .class("pterm-actions")
        .children(
          h.button.on("click", o.beginAuth("github")).children("Continue with GitHub"),
          h.button.on("click", o.beginAuth("google")).children("Continue with Google"),
          h.button
            .class("is-quiet")
            .on("mouseenter", o.warm)
            .on("focus", o.warm)
            .on("click", o.launch("demo"))
            .children("Use instant edge shell"),
        ),
    );
}

function RetryPanel<M>(h: Html.H<M>, o: OverlayOptions<M>) {
  return h.div
    .class("pterm-retry")
    .attr("role", "status")
    .children(h.p.children(o.message), h.button.class("pterm-launch").on("click", o.release).children("Return to controls"));
}

function OverlayPanel<M>(h: Html.H<M>, o: OverlayOptions<M>) {
  switch (o.phase) {
    case "checking":
      return h.p.class("pterm-label").attr("role", "status").children("Checking access…");
    case "unlock":
      return UnlockPanel(h, o);
    case "idle":
      return o.configured ? LaunchControls(h, o) : h.p.class("pterm-label").children("Live demo is not configured.");
    case "connecting":
      return h.p.class("pterm-label").attr("role", "status").children("Opening your terminal…");
    default:
      return RetryPanel(h, o);
  }
}

/** The state panel over the screen; live removes it so it never obscures input. */
export function TerminalOverlay<M>(h: Html.H<M>, o: OverlayOptions<M>) {
  if (o.phase === "live") return null;
  // Keyed by phase, so each panel enters fresh (its entrance animation replays).
  return h.div.key(`overlay-${o.phase}`).class("pterm-overlay").children(OverlayPanel(h, o));
}

function PaneIcon<M>(h: Html.H<M>, d: ReadonlyArray<string>) {
  return h.svg
    .class("pterm-pane-icon")
    .attrs({
      width: "18",
      height: "18",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    // `focusable` (absent from Effect UI's SVG attribute table) keeps legacy engines from tabbing into icons.
    .attr("focusable" as "fill", "false")
    .children(
      h.rect.attrs({ x: "3", y: "4", width: "18", height: "16", rx: "2" }),
      d.map((path) => h.path.attr("d", path)),
    );
}

export type PaneMessages<M> = {
  readonly splitVertical: M;
  readonly splitHorizontal: M;
  readonly nextPane: M;
  readonly closePane: M;
};

export function PaneControls<M>(h: Html.H<M>, o: PaneMessages<M> & { readonly panes: PaneView; readonly error: string }) {
  const splitsDisabled = o.panes.pending || o.panes.count >= 4;
  const navigationDisabled = o.panes.pending || o.panes.count < 2;
  return h.nav
    .class("pterm-pane-controls")
    .attr("aria-label", "Pane controls")
    .children(
      h.button
        .class("pterm-split-primary")
        .attrs({ "aria-label": "Split pane left/right", title: "Split left/right" })
        .disabled(splitsDisabled)
        .on("click", o.splitVertical)
        .children(PaneIcon(h, ["M12 4v16"]), h.span.children("Split pane")),
      h.button
        .attrs({ "aria-label": "Split top/bottom", title: "Split top/bottom" })
        .disabled(splitsDisabled)
        .on("click", o.splitHorizontal)
        .children(PaneIcon(h, ["M3 12h18"])),
      h.button
        .attrs({ "aria-label": "Next pane", title: "Next pane" })
        .disabled(navigationDisabled)
        .on("click", o.nextPane)
        .children(PaneIcon(h, ["M12 4v16m3-11 3 3-3 3m-3-3h6"])),
      h.button
        .attrs({ "aria-label": "Close view", title: "Close view" })
        .disabled(navigationDisabled)
        .on("click", o.closePane)
        .children(PaneIcon(h, ["m9 9 6 6m0-6-6 6"])),
      h.span
        .class("pterm-pane-count")
        .children(`${o.panes.count} / 4`, h.span.class("pterm-pane-count-label").children(" panes")),
      h.span.class("pterm-pane-status").attr("role", "status").children(o.error || (o.panes.pending ? "Updating panes…" : "")),
    );
}

export function SessionControls<M>(
  h: Html.H<M>,
  o: { readonly phase: TerminalPhase; readonly identity: IdentityView | null; readonly release: M; readonly logout: M },
) {
  const running = o.phase === "live" || o.phase === "connecting";
  return h.nav
    .class("pterm-controls")
    .attr("aria-label", "Shell controls")
    .children(
      running && h.button.on("click", o.release).children(o.phase === "connecting" ? "Cancel launch" : "Release session"),
      o.identity && h.button.on("click", o.logout).children("Sign out"),
    );
}

/**
 * The Info disclosure behaves like the popover it looks like: Escape closes it
 * and returns focus to its summary, and a press outside it closes it.
 */
export const DismissDisclosure = engineMount(
  "DismissDisclosure",
  { args: {} },
  {
    acquire: (details: HTMLDetailsElement) => {
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || !details.open) return;
        event.preventDefault();
        details.open = false;
        details.querySelector("summary")?.focus();
      };
      const onPointer = (event: PointerEvent) => {
        if (details.open && !details.contains(event.target as Node | null)) details.open = false;
      };
      details.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onPointer);
      return () => {
        details.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointer);
      };
    },
    release: (stop) => stop(),
  },
);

const shortcut = <M>(h: Html.H<M>, key: string, label: string) =>
  h.span.children(h.kbd.children("Ctrl+a"), " ", h.kbd.children(key), ` ${label}`);

export function TerminalInfo<M, C extends View.Children<M> = []>(
  h: Html.H<M>,
  o: {
    readonly native: boolean;
    readonly backend?: SessionBackend | undefined;
    readonly identity: IdentityView | null;
    readonly startupMs: number | null;
    readonly live: boolean;
    readonly focused: string;
    readonly children?: C | undefined;
  },
) {
  const runtime = o.backend ?? (o.native ? "native" : "edge");
  return h.details
    .class("pterm-info")
    .onMount(DismissDisclosure({}))
    .children(
      h.summary.attr("aria-label", "Info & shortcuts").children("Info"),
      h.div
        .class("pterm-info-body")
        .children(
          h.aside
            .class("pterm-facts")
            .attr("aria-label", "Session details")
            .children(
              h.span.children(h.b.children("Runtime"), ` ${runtime === "native" ? "Linux" : "Edge demo"}`),
              h.span.children(h.b.children("Network"), " blocked"),
              h.span.children(h.b.children("Files"), " temporary"),
              o.identity && h.span.children(h.b.children("Signed in"), ` ${o.identity.display} (${o.identity.provider})`),
              o.startupMs !== null &&
                o.live &&
                h.span
                  .attr("title", "Measured in this browser from launch to accepted session and visible terminal output")
                  .children(h.b.children("Ready in"), ` ${(o.startupMs / 1_000).toFixed(1)}s`),
              o.live && o.focused !== "" && h.span.children(h.b.children("Focused terminal"), ` ${o.focused}`),
            ),
          runtime === "edge" && h.p.class("pterm-info-note").children("Limited demo commands, not a native Linux toolchain."),
          h.aside
            .class("pterm-shortcuts")
            .attr("aria-label", "Terminal pane shortcuts")
            .children(
              shortcut(h, "%", "split left/right"),
              shortcut(h, '"', "split top/bottom"),
              shortcut(h, "o", "next pane"),
              shortcut(h, "x", "kill pane"),
            ),
          h.p
            .class("pterm-info-note")
            .children(
              "Click a pane to type there. This demo is disposable: switching runtime or closing this window releases its session. Install phux to keep your work running.",
            ),
        )
        .children(o.children ?? []),
    );
}

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
