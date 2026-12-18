import { engineMount } from "../../ui/engine";
import { siteModelContext } from "../../webmcp";
import { openSession } from "./kernel";
import { program } from "./plot";
import { PLAYGROUND, programs } from "./scenario";
import { bindDividers } from "./resize";
import { bindDrag } from "./drag";
import { bindJourney } from "./transition";

function mount(root: HTMLElement, session: Awaited<ReturnType<typeof openSession>>) {
  const desk = root.querySelector<HTMLElement>(".pg-desk")!;
  const input = root.querySelector<HTMLInputElement>("#wave")!;
  const command = root.querySelector<HTMLInputElement>("#phux-command")!;
  const output = root.querySelector(".pg-output")!;
  const picker = root.querySelector("select")!;
  const clock = root.querySelector(".pg-clock")!;
  const buttons = Array.from(desk.querySelectorAll<HTMLButtonElement>(".pg-pane"));
  const control = (name: string) => root.querySelector<HTMLButtonElement>(`:is(.pg-actions,.pg-away) [data-action="${name}"]`)!;
  const panes = new Map<number, ReturnType<typeof program>>();
  const events = new AbortController();
  const { signal } = events;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches;
  let focused = 1;
  let zoom = false;
  let detached = false;
  let visible = false;
  let timer: number | undefined;
  const layout = () => session.layout(desk.clientWidth, desk.clientHeight);
  const dividers = bindDividers(desk, session, refresh, signal);

  function toggleIcon(name: string, label: string, path: string) {
    const button = control(name);
    button.title = label;
    button.setAttribute("aria-label", label);
    button.querySelector("path")!.setAttribute("d", path);
  }

  function spawn(id: number) {
    const canvas = buttons[id - 1]!.querySelector("canvas")!;
    panes.set(id, program(canvas, [38, 211, 170, 295][id - 1]!, programs[id - 1]!, refresh));
  }

  function chrome() {
    root.querySelector("label")!.htmlFor = root.dataset.view === "terminal" ? command.id : input.id;
    const single = panes.size === 1;
    const live = root.querySelector(".pg-live")!;
    const failed = [...panes.values()].every(p => p.state.error);
    live.textContent = failed ? "Stopped" : paused ? "Paused" : "Live in your browser";
    control("close").hidden = single;
    control("zoom").hidden = single;
    toggleIcon("zoom", zoom ? "Restore" : "Zoom", zoom ? "M8 3v5H3m14 0h-5V3M3 12h5v5m4 0v-5h5" : "M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5");
    toggleIcon("pause", paused ? "Play" : "Pause", paused ? "M6 3l10 7-10 7z" : "M7 4v12M13 4v12");
    control("split").disabled = panes.size >= 4;
    control("below").disabled = panes.size >= 4;
    control("swap").hidden = single;
    root.querySelectorAll<HTMLButtonElement>(".pg-lights button:not([data-action=detach])")
      .forEach(button => button.disabled = single);
    root.querySelector(".pg-session")!.textContent = ` / intake  ·  ${session.resourceCount()} ${single ? "process" : "processes"}`;
    const code = panes.get(focused)!.state.code;
    picker.value = programs.includes(code) ? code : "custom";
  }

  function refresh() {
    chrome();
    root.toggleAttribute("data-detached", detached);
    buttons.forEach((button, i) => {
      button.hidden = detached || !panes.has(i + 1) || (zoom && focused !== i + 1);
    });
    const rects = layout();
    dividers(zoom || detached);
    if (detached) {
      const count = session.resourceCount();
      desk.querySelector(".pg-registry")!.textContent = `phux-core · WebAssembly · ${count} ${count === 1 ? "process" : "processes"}`;
      return;
    }
    for (const rect of rects) {
      const active = rect.id === focused;
      if (zoom && !active) continue;
      const pane = panes.get(rect.id)!;
      const button = buttons[rect.id - 1]!;
      button.setAttribute("aria-pressed", String(active));
      button.dataset.id = String(rect.id);
      const name = programName(pane.state.code);
      button.querySelector(".pg-name")!.textContent = `⠿  @${rect.id}  ${name}`;
      button.setAttribute("aria-label", `Pane ${rect.id}: ${name}`);
      button.querySelector("canvas")!.hidden = pane.monitor();
      button.querySelector<HTMLElement>(".pg-monitor")!.hidden = !pane.monitor();
      button.querySelector(".pg-error")!.textContent = pane.state.error;
      Object.assign(button.style, {
        insetInlineStart: `${zoom ? 0 : rect.x}px`, top: `${zoom ? 0 : rect.y}px`,
        width: zoom ? "100%" : `${rect.width}px`, height: zoom ? "100%" : `${rect.height}px`,
      });
      pane.redraw();
    }
    updateMonitors();
  }

  function listing() {
    const list = Array.from(panes, ([key, p]) =>
      `@${key}  ${programName(p.state.code).padEnd(9)}  ${session.tag(key)}   ${String(p.state.tick).padStart(6)}`);
    return `ID  PROGRAM    RESOURCE   TICKS\n${list.join("\n")}`;
  }

  function updateMonitors() {
    if (root.dataset.view === "desktop") {
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      if (clock.textContent !== time) clock.textContent = time;
    }
    for (const [id, pane] of panes) {
      if (!pane.monitor()) continue;
      const text = `phux-core  /  WebAssembly\n\n${listing()}`;
      const monitor = buttons[id-1]!.querySelector(".pg-monitor")!;
      if (monitor.textContent !== text) monitor.textContent = text;
    }
  }

  function tick() {
    if (!visible || document.hidden) return;
    panes.forEach(p => p.step(paused));
    updateMonitors();
    if (detached) {
      const frames = Array.from(panes.values()).reduce((n, p) => n + p.state.tick, 0);
      desk.querySelector(".pg-progress")!.textContent = `${frames} frames computed`;
    }
  }

  function focus(id: number) {
    focused = id;
    input.value = panes.get(id)!.state.code;
    refresh();
    tick();
  }

  function split(stacked: boolean) {
    const id = buttons.findIndex((_, index) => !panes.has(index + 1)) + 1;
    if (!id || !session.split(focused, id, Number(stacked))) return;
    spawn(id);
    zoom = false;
    focus(id);
  }

  function nextPane() {
    const ids = layout().map(p => p.id);
    return ids[(ids.indexOf(focused) + 1) % ids.length]!;
  }

  function relocate(from: number, to: number, edge: number) {
    if (!session.relocate(from, to, edge)) return;
    zoom = false;
    focus(from);
  }

  // A deliberately small command surface over the same instance as drag/drop.
  // No shell evaluation, subprocesses or network calls.
  function runCommand(line: string) {
    if (line === "clear") return "";
    if (line === "phux ls") return listing();
    const swap = /^phux swap-pane @([1-4]) @([1-4])$/.exec(line);
    const move = /^phux mv --split (horizontal|vertical) @([1-4]) @([1-4])$/.exec(line);
    if (!swap && !move) return "Local commands: phux ls · phux swap-pane @1 @2 · phux mv --split horizontal @1 @2 · clear";
    const ids = (swap ?? move)!.slice(-2).map(Number);
    const edge = move ? (move[1] === "horizontal" ? 4 : 2) : 0;
    if (!session.relocate(ids[0]!, ids[1]!, edge)) return "Choose two different panes from phux ls.";
    zoom = false;
    refresh();
    const order = layout().map(p => `@${p.id}`).join("  ");
    return `intake  ${order}`;
  }

  function close() {
    if (!session.close(focused)) return;
    panes.get(focused)!.stop();
    panes.delete(focused);
    zoom = false;
    focus(layout()[0]!.id);
  }

  function snapshot() {
    return { focused, paused, zoom, detached, view: root.dataset.view, resources: session.resourceCount(),
      panes: layout().map(rect => ({ ...rect, tag: session.tag(rect.id), ...panes.get(rect.id)!.state })) };
  }

  const actions = {
    split: () => split(false), below: () => split(true), close,
    swap: () => relocate(focused, nextPane(), 0),
    detach: () => { detached = true; refresh(); tick(); control("attach").focus({ preventScroll: true }); },
    attach: () => { detached = false; refresh(); control("detach").focus({ preventScroll: true }); },
    next: () => focus(nextPane()),
    zoom: () => { zoom = panes.size > 1 && !zoom; refresh(); },
    pause: () => { paused = !paused; refresh(); tick(); },
    reset: () => {
      const code = programs[focused - 1]!;
      panes.get(focused)!.run(code);
      focus(focused);
    },
  };
  const act = (action: unknown) => {
    if (typeof action !== "string" || !Object.hasOwn(actions, action)) throw new Error("Unknown pane action");
    actions[action as keyof typeof actions]();
    return snapshot();
  };
  const controller = { snapshot, act };
  spawn(1);
  if (session.split(1, 2, Number(desk.clientWidth < 580))) spawn(2);
  root.dataset.ready = "";
  bindDrag(desk, relocate, signal);
  bindJourney(root, motion, refresh, signal);
  focus(1);
  const resize = new ResizeObserver(refresh);
  resize.observe(desk);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    clearInterval(timer);
    if (visible) {
      tick();
      timer = window.setInterval(tick, 75);
    }
  });
  observer.observe(root);
  motion.addEventListener("change", () => { paused = motion.matches; refresh(); }, { signal });
  root.addEventListener("click", e => {
    const button = (e.target as Element).closest("button");
    if (button?.dataset.action) act(button.dataset.action);
    if (button?.dataset.id) focus(Number(button.dataset.id));
  }, { signal });
  desk.addEventListener("dblclick", e => {
    if ((e.target as Element).closest(".pg-pane")) actions.zoom();
  }, { signal });
  root.addEventListener("submit", e => {
    e.preventDefault();
    if (root.dataset.view === "terminal") {
      output.textContent = runCommand(command.value.trim().replace(/\s+/g, " "));
      command.value = "";
      command.focus({ preventScroll: true });
      return;
    }
    panes.get(focused)!.run(input.value.trim());
    refresh();
  }, { signal });
  picker.addEventListener("change", () => {
    if (picker.value === "custom") {
      input.select();
      return;
    }
    input.value = picker.value;
    input.form!.requestSubmit();
  }, { signal });
  root.addEventListener("keydown", e => {
    if (e.key === "Escape" && detached) return actions.attach();
    if (e.key === "Escape" && zoom) actions.zoom();
    if (e.target instanceof HTMLButtonElement && e.target.dataset.id && e.key.startsWith("Arrow")) {
      e.preventDefault();
      actions.next();
      buttons[focused - 1]!.focus();
    }
  }, { signal });
  Object.defineProperty(window, "phuxDemo", { value: controller, configurable: true });
  registerTools(controller);
  return () => {
    events.abort();
    resize.disconnect();
    observer.disconnect();
    clearInterval(timer);
    panes.forEach(p => p.stop());
    if (Reflect.get(window, "phuxDemo") === controller) Reflect.deleteProperty(window, "phuxDemo");
  };
}

function programName(code: string) {
  if (code === "registry") return "registry";
  return code === "orbit" || code === "fern" ? code : "wave";
}

export type PlaygroundController = { snapshot(): unknown; act(action: unknown): unknown };

function registerTools(controller: PlaygroundController) {
  const context = siteModelContext(globalThis);
  if (!context) return;
  void (async () => {
    await context.registerTool({
      name: PLAYGROUND.tools.snapshot, description: "Read the local PHUX panes, expressions and sample counts.",
      inputSchema: { type: "object", properties: {} }, execute: async () => controller.snapshot(),
      annotations: { readOnlyHint: true },
    });
    await context.registerTool({
      name: PLAYGROUND.tools.act, description: "Control the local PHUX panes. Reset restores the focused expression.",
      inputSchema: { type: "object", properties: { action: { type: "string", enum: PLAYGROUND.actions } }, required: ["action"] },
      execute: async input => controller.act(input.action), annotations: { readOnlyHint: false },
    });
  })().catch(() => { /* Optional browser integration. */ });
}

export const PlaygroundRuntime = engineMount("PlaygroundRuntime", { args: {} }, {
  acquire: async (root: HTMLElement) => {
    try {
      return mount(root, await openSession());
    } catch {
      root.querySelector(".pg-fallback")!.firstChild!.textContent = "Couldn’t start PHUX in this tab. ";
      return () => {};
    }
  },
  release: dispose => dispose(),
});
