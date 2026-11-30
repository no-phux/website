/**
 * The native fabric's engines (src/ui/engine.ts), each on the element it
 * belongs to: the fabric poll, the layout's viewport, the glass surface's
 * tilt, the wires' sleep, the inspected session's lines, dragging a view to
 * another slot, and pointer exploration over the stage.
 */
import { Schema } from "effect";
import { readFabric, type FabricRead, type FabricSession } from "../../../../components/prototype/vgpu/fabric";
import { nearestFabricSlot, type FabricLayout, type Rect } from "../../../../components/prototype/vgpu/fabric-layout";
import { retainSceneTransport, sceneFetch } from "../../../../components/prototype/vgpu/transport";
import { engineMount } from "../../../engine.ts";

/** Reads the fabric every 500 ms while the page is visible; `generation` marks which mutation a read belongs after. */
export const PollFabric = engineMount("PollFabric", {
  args: { visible: Schema.Boolean, generation: Schema.Number, after: Schema.Number, revision: Schema.String },
}, {
  acquire: (_: HTMLElement, args, emit: (read: { generation: number; read: FabricRead | null } | { generation: number; failed: true }) => void) => {
    const release = retainSceneTransport();
    const abort = new AbortController();
    const latest = { ...args };
    let timer: ReturnType<typeof setTimeout> | undefined, inFlight = false;
    const poll = async () => {
      if (abort.signal.aborted || !latest.visible || inFlight) return;
      inFlight = true;
      const generation = latest.generation;
      try {
        const read = await readFabric({ after: latest.after, revision: latest.revision }, abort.signal);
        if (!abort.signal.aborted) emit({ generation, read });
      } catch {
        if (!abort.signal.aborted) emit({ generation, failed: true });
      } finally {
        inFlight = false;
        if (!abort.signal.aborted && latest.visible) timer = setTimeout(poll, 500);
      }
    };
    void poll();
    return {
      set(next: typeof args) {
        const returned = next.visible && !latest.visible;
        Object.assign(latest, next);
        if (returned) { clearTimeout(timer); void poll(); }
      },
      stop() { abort.abort(); clearTimeout(timer); release(); },
    };
  },
  update: (handle, args) => handle.set(args),
  release: (handle) => handle.stop(),
});

/** The layout's viewport: the page width, and the parent's height inside the homepage's frame. */
export const TrackViewport = engineMount("TrackViewport", { args: {} }, {
  acquire: (node: HTMLElement, _, emit: (size: { w: number; h: number }) => void) => {
    const view = node.ownerDocument.defaultView!;
    const doc = node.ownerDocument.documentElement;
    let viewport: Window = view;
    // An expanded iframe is content height, never the viewport baseline for layout.
    try {
      if (new URLSearchParams(view.location.search).get("embedded") === "home" && view.parent.location.origin === view.location.origin) viewport = view.parent;
    } catch { /* A cross-origin embed retains its own viewport. */ }
    let last = "";
    const resize = () => {
      const size = { w: doc.clientWidth, h: viewport.innerHeight };
      const key = `${size.w}x${size.h}`;
      if (key !== last) { last = key; emit(size); }
    };
    const message = (event: MessageEvent) => {
      if (event.origin === view.location.origin && event.source === view.parent && event.data?.type === "phux:hero-viewport") resize();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(doc); view.addEventListener("resize", resize); view.addEventListener("message", message); resize();
    return () => { observer.disconnect(); view.removeEventListener("resize", resize); view.removeEventListener("message", message); };
  },
  release: (stop) => stop(),
});

/** Leans the glass surface toward a mouse pointer. */
export const TiltSurface = engineMount("TiltSurface", { args: {} }, {
  acquire: (surface: HTMLElement) => {
    const tilt = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = surface.getBoundingClientRect();
      surface.style.setProperty("--surface-rx", `${((event.clientY - box.top) / box.height - .5) * -1.4}deg`);
      surface.style.setProperty("--surface-ry", `${((event.clientX - box.left) / box.width - .5) * 1.4}deg`);
    };
    const untilt = () => { surface.style.setProperty("--surface-rx", "0deg"); surface.style.setProperty("--surface-ry", "0deg"); };
    surface.addEventListener("pointermove", tilt);
    surface.addEventListener("pointerleave", untilt);
    return () => { surface.removeEventListener("pointermove", tilt); surface.removeEventListener("pointerleave", untilt); };
  },
  release: (stop) => stop(),
});

/** Pauses the wires' animations, and the packets', while the page is hidden or the wires are off screen. */
export const SleepWires = engineMount("SleepWires", { args: { visible: Schema.Boolean } }, {
  acquire: (wires: SVGSVGElement, { visible }) => {
    const state = { visible, onScreen: true };
    const sync = () => {
      const sleep = !state.visible || !state.onScreen;
      const packets = wires.parentElement?.querySelector(".fabric-packets");
      wires.classList.toggle("fabric-sleeping", sleep);
      packets?.classList.toggle("fabric-sleeping", sleep);
      if (sleep) wires.pauseAnimations(); else wires.unpauseAnimations();
    };
    const observer = new IntersectionObserver((entries) => { state.onScreen = entries[0]?.isIntersecting ?? false; sync(); });
    observer.observe(wires); sync();
    return { state, sync, observer };
  },
  update: (handle, { visible }) => { handle.state.visible = visible; handle.sync(); },
  release: (handle) => handle.observer.disconnect(),
});

/** While a session is inspected, reads its recent lines every second. */
export const ReadSessionDetail = engineMount("ReadSessionDetail", { args: { sessionId: Schema.String, visible: Schema.Boolean } }, {
  acquire: (_: HTMLElement, args, emit: (session: FabricSession) => void) => {
    const abort = new AbortController();
    const latest = { ...args };
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!latest.visible) { timer = setTimeout(poll, 1000); return; }
      try {
        const response = await sceneFetch(`/__scene/fabric/session?sessionId=${encodeURIComponent(args.sessionId)}`, { signal: abort.signal });
        if (response.ok) { const result = await response.json(); if (!abort.signal.aborted) emit(result.session || result); }
      } catch { /* The next read tries again. */ }
      if (!abort.signal.aborted) timer = setTimeout(poll, 1000);
    };
    void poll();
    return { latest, stop: () => { abort.abort(); clearTimeout(timer); } };
  },
  update: (handle, args) => Object.assign(handle.latest, args),
  release: (handle) => handle.stop(),
});

type DragEvent = { readonly started: string } | { readonly target: string } | { readonly finished: string; readonly target: string; readonly cancelled: boolean };

/**
 * Drags a session's view to another slot of its host (or ↑ / ↓ from the
 * handle). The view follows the pointer; the drop reorders, never migrates
 * the workload. A layout change (`epoch`), a blur, a scroll or a hidden page cancels.
 */
export const DragView = engineMount("DragView", {
  args: { id: Schema.String, epoch: Schema.Number, slots: Schema.Array(Schema.Struct({ id: Schema.String, x: Schema.Number, y: Schema.Number, w: Schema.Number, h: Schema.Number })) },
}, {
  acquire: (handle: HTMLButtonElement, args, emit: (event: DragEvent) => void) => {
    const view = handle.ownerDocument.defaultView!;
    const latest = { ...args };
    let drag: { node: HTMLElement; place: Rect; x: number; y: number; target: string } | null = null;
    const layoutOf = () => {
      const sessions = new Map(latest.slots.map((slot) => [slot.id, slot as Rect]));
      return { sessions, members: new Map([["", latest.slots.map((slot) => slot.id)]]) } as unknown as FabricLayout;
    };
    const finish = (cancelled: boolean) => {
      if (!drag) return;
      drag.node.style.transform = "";
      drag.node.classList.remove("node-dragging");
      const { target } = drag;
      drag = null;
      emit({ finished: latest.id, target, cancelled });
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const place = latest.slots.find((slot) => slot.id === latest.id);
      const node = handle.closest<HTMLElement>(".fabric-node");
      if (!place || !node) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      drag = { node, place, x: event.clientX, y: event.clientY, target: latest.id };
      node.classList.add("node-dragging");
      emit({ started: latest.id });
    };
    const move = (event: PointerEvent) => {
      if (!drag) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      drag.node.style.transform = `translate3d(${dx}px,${dy}px,0)`;
      const target = nearestFabricSlot(layoutOf(), latest.id, { x: drag.place.x + drag.place.w / 2 + dx, y: drag.place.y + drag.place.h / 2 + dy });
      if (target !== drag.target) { drag.target = target; emit({ target }); }
    };
    const up = () => finish(false);
    const cancel = () => finish(true);
    const visibility = () => { if (handle.ownerDocument.hidden) cancel(); };
    handle.addEventListener("pointerdown", down);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", cancel);
    handle.addEventListener("lostpointercapture", cancel);
    view.addEventListener("blur", cancel);
    view.addEventListener("scroll", cancel, true);
    handle.ownerDocument.addEventListener("visibilitychange", visibility);
    return {
      latest,
      cancel,
      stop: () => {
        cancel();
        handle.removeEventListener("pointerdown", down);
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", cancel);
        handle.removeEventListener("lostpointercapture", cancel);
        view.removeEventListener("blur", cancel);
        view.removeEventListener("scroll", cancel, true);
        handle.ownerDocument.removeEventListener("visibilitychange", visibility);
      },
    };
  },
  update: (handle, args) => {
    const moved = args.epoch !== handle.latest.epoch;
    Object.assign(handle.latest, args);
    if (moved) handle.cancel();
  },
  release: (handle) => handle.stop(),
});

const ExploreSession = Schema.Struct({ id: Schema.String, hostId: Schema.String, kind: Schema.String, paused: Schema.Boolean, parentSessionId: Schema.optional(Schema.NullOr(Schema.String)) });
const PlaceSchema = Schema.Struct({ x: Schema.Number, y: Schema.Number, w: Schema.Number, h: Schema.Number });
type ExploreEvent =
  | { readonly engaged: true }
  | { readonly unfold: string }
  | { readonly branch: string; readonly right: boolean }
  | { readonly next: true }
  | { readonly left: true }
  | { readonly returned: true };

/**
 * Pointer exploration over the stage: the aura follows the pointer; resting
 * near a session unfolds it (220 ms), and resting longer asks to branch it
 * (950 ms); leaving the stage folds everything away after 1.8 s; → from the
 * focused stage unfolds the next session. It reports what the pointer did and
 * leaves the decision to the fabric.
 */
export const ExploreStage = engineMount("ExploreStage", {
  args: { enabled: Schema.Boolean, visible: Schema.Boolean, sessions: Schema.Array(ExploreSession), places: Schema.Record(Schema.String, PlaceSchema) },
}, {
  acquire: (element: HTMLElement, args, emit: (event: ExploreEvent) => void) => {
    const latest = { ...args };
    const aura = element.querySelector<HTMLElement>(".exploration-aura");
    let revealTimer: ReturnType<typeof setTimeout>, branchTimer: ReturnType<typeof setTimeout>, leaveTimer: ReturnType<typeof setTimeout>;
    let candidate = "", lastMove = 0, pointerX = 0;
    const cancelDwell = () => { candidate = ""; clearTimeout(revealTimer); clearTimeout(branchTimer); };
    const blocked = () => !latest.visible || Boolean(element.querySelector('[role="dialog"],.glass-controls,.fabric-world[data-arranging]'));
    const move = (event: PointerEvent) => {
      if (!latest.enabled) return;
      if (blocked() || (event.target as Element).closest('input,.glass-controls,[role="dialog"]')) { cancelDwell(); return; }
      clearTimeout(leaveTimer);
      const box = element.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
      pointerX = x * 2 - 1;
      if (aura) { aura.style.transform = `translate3d(${event.clientX - box.left - 140}px,${event.clientY - box.top - 140}px,0)`; aura.style.opacity = ".55"; }
      const now = performance.now(); if (now - lastMove < 120) return; lastMove = now; emit({ engaged: true });
      const all = latest.sessions.filter((s) => s.id !== "scene" && latest.places[s.id]).slice(0, 7);
      const nearest = all
        .map((session) => { const place = latest.places[session.id]!; return { session, distance: Math.hypot(x - (place.x + place.w / 2) / 100, y - (place.y + place.h / 2) / 100) }; })
        .sort((a, b) => a.distance - b.distance)[0];
      if (!nearest || nearest.distance > .46) { cancelDwell(); return; }
      if (candidate === nearest.session.id) return;
      candidate = nearest.session.id; clearTimeout(revealTimer); clearTimeout(branchTimer);
      const id = nearest.session.id;
      revealTimer = setTimeout(() => { if (!blocked()) emit({ unfold: id }); }, 220);
      branchTimer = setTimeout(() => { if (!blocked()) emit({ branch: id, right: pointerX > .5 }); }, 950);
    };
    const leave = () => {
      if (!latest.enabled) return;
      if (aura) aura.style.opacity = "0";
      cancelDwell();
      leaveTimer = setTimeout(() => emit({ left: true }), 1800);
    };
    const focus = (event: FocusEvent) => { if ((event.target as Element).closest('input,textarea,select,[role="dialog"],.glass-controls')) cancelDwell(); };
    const keyboard = (event: KeyboardEvent) => {
      if (!latest.enabled || event.target !== element || event.key !== "ArrowRight") return;
      event.preventDefault();
      if (!blocked()) emit({ next: true });
    };
    element.addEventListener("pointermove", move, { passive: true }); element.addEventListener("pointerdown", move, { passive: true });
    element.addEventListener("pointerleave", leave); element.addEventListener("keydown", keyboard); element.addEventListener("focusin", focus);
    return {
      latest,
      set(next: typeof args) {
        const returned = next.visible && !latest.visible;
        if (next.visible !== latest.visible) cancelDwell();
        Object.assign(latest, next);
        if (returned) emit({ returned: true });
      },
      stop() {
        cancelDwell(); clearTimeout(leaveTimer);
        element.removeEventListener("pointermove", move); element.removeEventListener("pointerdown", move);
        element.removeEventListener("pointerleave", leave); element.removeEventListener("keydown", keyboard); element.removeEventListener("focusin", focus);
      },
    };
  },
  update: (handle, args) => handle.set(args),
  release: (handle) => handle.stop(),
});

