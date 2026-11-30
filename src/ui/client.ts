/**
 * The browser entry for Effect UI islands. Every `[data-fluid-island]` that
 * src/ui/render.ts wrote is hydrated with its own module, so a page downloads
 * only the islands it starts. Hydration adopts the server's nodes; links and
 * native forms in them already work before it finishes.
 *
 * This entry imports no Effect code itself. Islands that only polish markup
 * that already works start late, so the runtime (src/ui/hydrate.ts) loads only
 * when a page needs it:
 * - SiteNav (the top bar's gliding hover) starts on the first pointer or focus
 *   over the bar; until then its links are plain anchors.
 * - Consent starts once the browser is idle for a visitor with no standing
 *   choice, or when a "Privacy choices" control asks for it; a visitor who has
 *   chosen (or sends Global Privacy Control) never loads it.
 * - CopyCommand and InstallDock are the page's content and start at once.
 */
import type { IslandName } from "./islands.ts";
import { requestConsentOpen } from "./islands/consent-events.ts";
import { consentState, instrument } from "../lib/consent.ts";

const ISLANDS: ReadonlySet<string> = new Set<IslandName>(["SiteNav", "Consent", "CopyCommand", "InstallDock"]);

function isIsland(name: string | undefined): name is IslandName {
  return name !== undefined && ISLANDS.has(name);
}

async function hydrate(container: HTMLElement) {
  const name = container.dataset.fluidIsland;
  const script = container.nextElementSibling;
  if (container.hasAttribute("data-fluid-hydrated")) return;
  if (!isIsland(name) || !(script instanceof HTMLScriptElement) || !script.hasAttribute("data-fluid-state")) return;
  container.dataset.fluidHydrated = "";
  const state = JSON.parse(script.textContent ?? "{}");
  const { hydrateIsland } = await import("./hydrate.ts");
  await hydrateIsland(name, container, state);
}

const whenIdle = (start: () => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 2000 }) : setTimeout(start, 200);

/** Starts on the first pointer or keyboard focus that reaches the island. */
function onFirstInteraction(container: HTMLElement, start: () => void) {
  const go = () => {
    container.removeEventListener("pointerover", go);
    container.removeEventListener("focusin", go);
    start();
  };
  container.addEventListener("pointerover", go);
  container.addEventListener("focusin", go);
}

function schedule(container: HTMLElement) {
  const start = () => void hydrate(container);
  switch (container.dataset.fluidIsland) {
    case "SiteNav":
      return onFirstInteraction(container, start);
    case "Consent":
      // Reopening goes through the click handler below.
      if (consentState() === null) whenIdle(start);
      return;
    default:
      return start();
  }
}

function hydrateAll() {
  for (const container of document.querySelectorAll<HTMLElement>("[data-fluid-island]:not([data-fluid-hydrated])")) {
    if (container.dataset.fluidScheduled !== undefined) continue;
    container.dataset.fluidScheduled = "";
    schedule(container);
  }
}

// "Privacy choices" controls live outside the consent island; they reach it as
// a document event (src/ui/islands/consent.ts), starting it first if it has
// not started yet.
document.addEventListener("click", (event) => {
  const opener = (event.target as Element | null)?.closest?.("[data-consent-open]");
  if (!opener) return;
  event.preventDefault();
  requestConsentOpen();
  for (const container of document.querySelectorAll<HTMLElement>('[data-fluid-island="Consent"]')) void hydrate(container);
});

// Consent-gated measurement: a no-op until the visitor chooses "Allow".
instrument();
hydrateAll();
// Documentation pages swap documents in place (Astro's ClientRouter).
document.addEventListener("astro:page-load", hydrateAll);
