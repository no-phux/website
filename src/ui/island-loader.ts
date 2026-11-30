/// <reference types="vite/client" />
/**
 * Starts and stops the Effect UI islands on a page. It holds no Effect code:
 * each island's entry (`src/ui/islands/<Name>.island.ts`, found by file name)
 * and the Effect runtime it pulls in load only when the island starts, at the
 * time its `data-fluid-load` asks for (src/ui/islands.ts).
 */
import type { IslandStart, StopIsland } from "./islands.ts";

type Entry = () => Promise<{ default: IslandStart }>;

const ENTRY = /\/([A-Za-z0-9]+)\.island\.ts$/;

/** Island entries by name. Each is its own chunk; nothing here imports them. */
export const islandEntries: ReadonlyMap<string, Entry> = new Map(
  Object.entries(import.meta.glob<{ default: IslandStart }>("./islands/*.island.ts")).map(([path, load]) => [
    ENTRY.exec(path)?.[1] ?? path,
    load,
  ]),
);

const running = new Map<Element, StopIsland>();

/**
 * Starts one island now, whatever its load: a no-op when it has started.
 * Resolves once its entry has loaded and it is running.
 */
export async function startIsland(container: HTMLElement): Promise<void> {
  const name = container.dataset.fluidIsland;
  const script = container.nextElementSibling;
  if (container.hasAttribute("data-fluid-hydrated")) return;
  if (!(script instanceof HTMLScriptElement) || !script.hasAttribute("data-fluid-state")) return;
  const entry = name === undefined ? undefined : islandEntries.get(name);
  if (!entry) {
    console.error(`No island entry src/ui/islands/${name}.island.ts`);
    return;
  }
  container.dataset.fluidHydrated = "";
  const state: unknown = JSON.parse(script.textContent ?? "{}");
  const start = (await entry()).default;
  if (!container.isConnected) return;
  const mode = container.hasAttribute("data-fluid-client-only") ? "client" : "hydrate";
  running.set(container, start(container, state, mode));
}

const whenIdle = (start: () => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 2000 }) : setTimeout(start, 200);

/** On the first pointer or keyboard focus that reaches the island. */
function onFirstInteraction(container: HTMLElement, start: () => void) {
  const go = () => {
    container.removeEventListener("pointerover", go);
    container.removeEventListener("focusin", go);
    start();
  };
  container.addEventListener("pointerover", go);
  container.addEventListener("focusin", go);
}

/**
 * When the island nears the viewport. The container has no box of its own
 * (`display: contents`), so its children are watched, or its parent when it
 * has none yet.
 */
function onVisible(container: HTMLElement, start: () => void) {
  if (!("IntersectionObserver" in window)) return start();
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      start();
    },
    { rootMargin: "200px" },
  );
  const targets = container.children.length > 0 ? [...container.children] : [container.parentElement ?? container];
  for (const target of targets) observer.observe(target);
}

function schedule(container: HTMLElement) {
  const start = () => void startIsland(container);
  switch (container.dataset.fluidLoad ?? "eager") {
    case "interaction":
      return onFirstInteraction(container, start);
    case "visible":
      return onVisible(container, start);
    case "idle":
      return whenIdle(start);
    case "manual":
      return;
    default:
      return start();
  }
}

/** Schedules every island on the page that has not been scheduled. */
export function scheduleIslands() {
  for (const container of document.querySelectorAll<HTMLElement>("[data-fluid-island]:not([data-fluid-hydrated])")) {
    if (container.dataset.fluidScheduled !== undefined) continue;
    container.dataset.fluidScheduled = "";
    schedule(container);
  }
}

/** Stops the islands whose containers left the document (a client-side navigation swapped them out). */
export function stopDetachedIslands() {
  for (const [container, stop] of running) {
    if (container.isConnected) continue;
    running.delete(container);
    stop();
  }
}
