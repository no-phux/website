/**
 * `RunTerminal`: one launch of the hosted terminal on its canvas host, the
 * phux-web client (WebSocket, wire codec, libghostty-vt) for as long as the
 * element lives. Controls reach the client as ordered requests in the args.
 */
import { Schema } from "effect";
import { waitForMeaningfulCanvasPaint } from "../../components/terminal/canvas-readiness.ts";
import {
  ctrlLatchOf,
  mountPhuxTerminal,
  terminalCellMetrics,
  terminalGeometry,
  type HostedEvent,
  type PhuxController,
} from "../../components/terminal/core.ts";
import { engineMount } from "../engine.ts";
import { ClientRequest, Mode, type PaneAction, type SessionView } from "./schema.ts";

export type EngineEvent =
  | { readonly type: "session"; readonly session: SessionView }
  | { readonly type: "ended"; readonly event: Extract<HostedEvent, { type: "close" | "error" }> }
  | { readonly type: "panes"; readonly count: number; readonly focused: string; readonly pending: boolean; readonly error: string }
  | { readonly type: "modifiers"; readonly ctrl: boolean }
  | { readonly type: "pane-failed"; readonly error: string }
  | { readonly type: "ready"; readonly startupMs: number }
  | { readonly type: "failed" };

export type TerminalRun = {
  readonly abort: AbortController;
  readonly emit: (event: EngineEvent) => void;
  client: PhuxController | undefined;
  canvas: HTMLCanvasElement | undefined;
  /** The last request this run has handled (or skipped as older than the run). */
  handled: number;
  /** Whether the live screen has taken focus once. */
  focused: boolean;
};

export let canvases = 0;

export function stopRun(run: TerminalRun) {
  run.abort.abort();
  run.client?.close();
}

export function sessionOf(event: Extract<HostedEvent, { type: "phux.session.v1" }>): SessionView {
  return {
    backend: event.backend,
    expiresAt: event.expiresAt,
    ...(event.fallbackReason ? { fallbackReason: event.fallbackReason } : {}),
    ...(event.pair ? { pair: event.pair } : {}),
  };
}

export type RunArgs = {
  readonly wsUrl: string;
  readonly mode: Mode;
  readonly cols: number;
  readonly rows: number;
  readonly focusOnReady: boolean;
};

/**
 * Focus the canvas once the component shows it live (it is hidden before), so
 * typing goes to the shell. A frame later if the screen is not visible yet.
 */
export function focusWhenLive(run: TerminalRun, live: boolean, focusOnReady: boolean) {
  if (!live || !focusOnReady || run.focused || run.abort.signal.aborted) return;
  run.focused = true;
  const focus = (attempts: number) => {
    const canvas = run.canvas;
    if (!canvas || run.abort.signal.aborted) return;
    canvas.focus();
    if (document.activeElement !== canvas && attempts > 0) requestAnimationFrame(() => focus(attempts - 1));
  };
  focus(10);
}

export async function startRun(run: TerminalRun, host: HTMLElement, args: RunArgs) {
  const signal = run.abort.signal;
  const began = performance.now();
  let accepted = false;
  try {
    // Let a newly opened dialog acquire its layout before choosing the grid.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    if (signal.aborted) return;
    const geometry = terminalGeometry(host.clientWidth, window.innerHeight * 0.55, args.cols, args.rows);
    const canvas = document.createElement("canvas");
    canvas.id = `phux-term-${++canvases}`;
    canvas.className = "pterm-canvas";
    canvas.width = geometry.cols * 8;
    canvas.height = geometry.rows * 16;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "Live hosted terminal. Click to focus and type commands.");
    // A distinct canvas per attempt: a late, cancelled mount never paints into
    // the next attempt or satisfies its readiness check with old pixels.
    host.replaceChildren(canvas);
    run.canvas = canvas;
    canvas.addEventListener(
      "phux-panes",
      (event) => {
        const state = (event as CustomEvent<{ count: number; focused: string; pending: boolean; error?: string }>).detail;
        run.emit({ type: "panes", count: state.count, focused: state.focused, pending: state.pending, error: state.error ?? "" });
      },
      { signal },
    );
    canvas.addEventListener(
      "phux-modifiers",
      (event) => {
        const held = ctrlLatchOf(event);
        if (held !== null) run.emit({ type: "modifiers", ctrl: held });
      },
      { signal },
    );
    const mounted = await mountPhuxTerminal({
      wsUrl: args.wsUrl,
      canvasId: canvas.id,
      ...geometry,
      mode: args.mode,
      signal,
      onEvent(event) {
        if (signal.aborted) return;
        if (event.type === "phux.session.v1") {
          accepted = true;
          run.emit({ type: "session", session: sessionOf(event) });
          return;
        }
        stopRun(run);
        run.emit({ type: "ended", event });
      },
    });
    if (signal.aborted) {
      mounted.close();
      return;
    }
    run.client = mounted;
    // Mount publishes measured cell metrics before resolving. Refit first:
    // the initial 8px estimate must never become the visible live geometry.
    observeSize(run, host, args);
    await waitForMeaningfulCanvasPaint(canvas, {
      signal,
      isGeometryReady: () => canvas.getBoundingClientRect().width <= (canvas.parentElement?.clientWidth ?? 0),
    });
    if (signal.aborted) return;
    if (!accepted) throw new Error("The server did not accept the hosted session.");
    run.emit({ type: "ready", startupMs: performance.now() - began });
  } catch {
    if (signal.aborted) return;
    stopRun(run);
    run.emit({ type: "failed" });
  }
}

export function observeSize(run: TerminalRun, host: HTMLElement, args: RunArgs) {
  const signal = run.abort.signal;
  const resize = () => {
    if (signal.aborted) return;
    const geometry = terminalGeometry(
      host.clientWidth,
      window.innerHeight * 0.55,
      args.cols,
      args.rows,
      terminalCellMetrics(host.querySelector("canvas")?.dataset ?? {}),
    );
    run.client?.resize(geometry.cols, geometry.rows);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  window.addEventListener("resize", resize, { signal });
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  resize();
}

export function perform(client: PhuxController, request: ClientRequest) {
  if (request.kind === "key") return client.sendKey(request.key);
  if (request.kind === "ctrl") return client.setCtrlLatch(request.held);
  const actions: Record<PaneAction, () => void> = {
    "split-vertical": () => client.splitPane("vertical"),
    "split-horizontal": () => client.splitPane("horizontal"),
    next: () => client.focusNextPane(),
    close: () => client.closePane(),
  };
  actions[request.action]();
}

export function handleRequests(run: TerminalRun, requests: ReadonlyArray<ClientRequest>) {
  for (const request of requests) {
    if (request.seq <= run.handled) continue;
    run.handled = request.seq;
    const client = run.client;
    if (!client || run.abort.signal.aborted) continue;
    if (request.kind !== "pane") {
      perform(client, request);
      continue;
    }
    try {
      perform(client, request);
      run.canvas?.focus();
    } catch (error) {
      run.emit({ type: "pane-failed", error: error instanceof Error ? error.message : String(error) });
    }
  }
}

/**
 * One launch of the hosted terminal on its canvas host: the phux-web client
 * (WebSocket, wire codec, libghostty-vt) for as long as the element lives.
 */
export const RunTerminal = engineMount(
  "RunTerminal",
  {
    args: {
      wsUrl: Schema.String,
      mode: Mode,
      cols: Schema.Number,
      rows: Schema.Number,
      focusOnReady: Schema.Boolean,
      /** The component shows the session live. */
      live: Schema.Boolean,
      requests: Schema.Array(ClientRequest),
    },
  },
  {
    acquire: (host: HTMLElement, args, emit: (event: EngineEvent) => void) => {
      const run: TerminalRun = {
        abort: new AbortController(),
        emit: (event) => {
          if (!run.abort.signal.aborted || event.type === "ended") emit(event);
        },
        client: undefined,
        canvas: undefined,
        // Requests made before this launch belong to an earlier one.
        handled: args.requests.reduce((last, request) => Math.max(last, request.seq), 0),
        focused: false,
      };
      void startRun(run, host, args);
      return run;
    },
    update: (run, args) => {
      handleRequests(run, args.requests);
      focusWhenLive(run, args.live, args.focusOnReady);
    },
    release: stopRun,
  },
);

