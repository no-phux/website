/**
 * The light lab's long-lived browser work, each an engine (src/ui/engine.ts)
 * owned by the element that needs it: the scene runtime's poll, the lab's
 * history and arrow-key navigation, the embedded hero's height report, and
 * the native screen read behind the runtime dialog. Page visibility arrives
 * as an arg; a poll pauses while the page is hidden and reads at once when it
 * returns.
 */
import { Schema } from "effect";
import { initialCursor, readRuntime, type RuntimeState } from "../../components/prototype/vgpu/runtime";
import { isBrowserConcept, retainSceneTransport, sceneFetch } from "../../components/prototype/vgpu/transport";
import { engineMount } from "../engine.ts";
import { readVariant, type Variant } from "./location.ts";

/** A poll that runs every `interval` ms while `visible`, one read at a time. */
function poller(interval: number, read: (signal: AbortSignal) => Promise<void>, visible: boolean) {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined, busy = false, shown = visible;
  const poll = async () => {
    if (busy || !shown || abort.signal.aborted) return;
    busy = true;
    try { await read(abort.signal); } finally { busy = false; }
    if (shown && !abort.signal.aborted) timer = setTimeout(poll, interval);
  };
  void poll();
  return {
    setVisible(next: boolean) {
      if (next === shown) return;
      shown = next;
      clearTimeout(timer);
      if (shown) void poll();
    },
    stop() { abort.abort(); clearTimeout(timer); },
  };
}

export type RuntimeRead = { readonly value: Partial<RuntimeState>; readonly reset: boolean } | { readonly failed: true };

/**
 * Holds the scene transport (the browser concept's worker) for as long as the
 * lab is open, and reads the runtime's state every 250 ms while the page is visible.
 */
export const RunSceneRuntime = engineMount("RunSceneRuntime", { args: { visible: Schema.Boolean } }, {
  acquire: (_: HTMLElement, { visible }, emit: (read: RuntimeRead) => void) => {
    const release = retainSceneTransport();
    let cursor = initialCursor;
    const poll = poller(250, async (signal) => {
      try {
        const read = await readRuntime(cursor, signal);
        if (signal.aborted) return;
        cursor = read.cursor;
        emit({ value: read.value, reset: read.reset });
      } catch {
        if (!signal.aborted) emit({ failed: true });
      }
    }, visible);
    return { poll, release };
  },
  update: ({ poll }, { visible }) => poll.setVisible(visible),
  release: ({ poll, release }) => { poll.stop(); release(); },
});

export type NavigationEvent = { readonly variant: Variant } | { readonly step: 1 | -1 };

/**
 * Reports Back/Forward between concepts, and ← / → pressed outside a control
 * while `arrows` is on (not over the runtime dialog or the live workspace).
 */
export const TrackLabNavigation = engineMount("TrackLabNavigation", { args: { arrows: Schema.Boolean } }, {
  acquire: (node: HTMLElement, { arrows }, emit: (event: NavigationEvent) => void) => {
    const view = node.ownerDocument.defaultView!;
    const state = { arrows };
    const pop = () => emit({ variant: readVariant(view.location.search) });
    const key = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,button,[contenteditable]")) return;
      if (!state.arrows) return;
      event.preventDefault();
      emit({ step: event.key === "ArrowRight" ? 1 : -1 });
    };
    view.addEventListener("popstate", pop);
    view.addEventListener("keydown", key);
    return { state, stop: () => { view.removeEventListener("popstate", pop); view.removeEventListener("keydown", key); } };
  },
  update: ({ state }, { arrows }) => { state.arrows = arrows; },
  release: ({ stop }) => stop(),
});

/**
 * Inside the homepage's frame (`?embedded=home`), tells the parent the stage's
 * height whenever it changes, and again whenever the parent asks.
 */
export const PublishHeroHeight = engineMount("PublishHeroHeight", { args: {} }, {
  acquire: (node: HTMLElement) => {
    const view = node.ownerDocument.defaultView!;
    if (view.parent === view) return () => {};
    let observer: ResizeObserver | undefined;
    let stage: Element | null = null;
    const publish = () => {
      if (!stage) return;
      view.parent.postMessage({ type: "phux:hero-height", height: Math.ceil(stage.getBoundingClientRect().height) }, view.location.origin);
    };
    // The parent asks again after it resets the frame; the stage may not have changed size.
    const ask = (event: MessageEvent) => {
      if (event.origin === view.location.origin && event.source === view.parent && event.data?.type === "phux:hero-viewport") publish();
    };
    // The stage is drawn by a child component, which may commit after this element.
    const attach = () => {
      stage = node.querySelector(".vibe-stage");
      if (!stage) return false;
      observer = new ResizeObserver(publish);
      observer.observe(stage);
      publish();
      return true;
    };
    // Give up after about two seconds: a concept without a stage has no height to report.
    let frame = 0, tries = 0;
    const wait = () => { if (!attach() && ++tries < 120) frame = requestAnimationFrame(wait); };
    wait();
    view.addEventListener("message", ask);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); view.removeEventListener("message", ask); };
  },
  release: (stop) => stop(),
});

export type ScreenRead = { readonly lines: readonly string[] } | { readonly error: string };

/** While the runtime dialog is open and the page visible, reads the scene's screen every 500 ms. */
export const ReadNativeScreen = engineMount("ReadNativeScreen", { args: { open: Schema.Boolean, visible: Schema.Boolean } }, {
  acquire: (_: HTMLDialogElement, args, emit: (read: ScreenRead) => void) => {
    let poll: ReturnType<typeof poller> | undefined;
    const state = { ...args };
    const read = async (signal: AbortSignal) => {
      try {
        const response = await sceneFetch("/__scene/screen", { signal });
        if (!response.ok) throw new Error("Native screen unavailable");
        const data = await response.json();
        if (!signal.aborted) emit({ lines: data.lines });
      } catch {
        if (!signal.aborted) emit({ error: isBrowserConcept ? "The browser workload could not be read." : "The native screen could not be read. Start bun run preview:vgpu." });
      }
    };
    const sync = () => {
      if (state.open && !poll) poll = poller(500, read, state.visible);
      else if (!state.open && poll) { poll.stop(); poll = undefined; }
      poll?.setVisible(state.visible);
    };
    sync();
    return {
      set(next: { open: boolean; visible: boolean }) { Object.assign(state, next); sync(); },
      stop() { poll?.stop(); },
    };
  },
  update: (handle, args) => handle.set(args),
  release: (handle) => handle.stop(),
});
