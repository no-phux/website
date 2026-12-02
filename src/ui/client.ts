/**
 * The browser entry for Effect UI islands. Every `[data-fluid-island]` that
 * src/ui/render.ts wrote starts with its own entry
 * (`src/ui/islands/<Name>.island.ts`), so a page downloads only the islands it
 * starts. Hydration adopts the server's nodes; links and native forms in them
 * already work before it finishes.
 *
 * This entry imports no Effect code itself. Each island starts at the time its
 * `data-fluid-load` names (src/ui/islands.ts; src/ui/island-loader.ts), so
 * the runtime loads only when a page needs it:
 * - SiteNav (the top bar's gliding hover) starts on `interaction`; until then
 *   its links are plain anchors.
 * - Consent is `manual`: it starts once the browser is idle for a visitor with
 *   no standing choice, or when a "Privacy choices" control asks for it; a
 *   visitor who has chosen (or sends Global Privacy Control) never loads it.
 * - CopyCommand and InstallDock are the page's content and start at once.
 */
import { scheduleIslands, startIsland, stopDetachedIslands } from "./island-loader.ts";
import { requestConsentOpen } from "./islands/consent-events.ts";
import { consentState, instrument } from "../lib/consent.ts";

const consentIslands = () => document.querySelectorAll<HTMLElement>('[data-fluid-island="Consent"]');

function startConsentIfUndecided() {
  if (consentState() !== null) return;
  const start = () => {
    for (const container of consentIslands()) void startIsland(container);
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 2000 });
  else setTimeout(start, 200);
}

function onPage() {
  stopDetachedIslands();
  scheduleIslands();
  startConsentIfUndecided();
}

// "Privacy choices" controls live outside the consent island; they reach it as
// a document event (src/ui/islands/consent.ts), starting it first if it has
// not started yet.
document.addEventListener("click", (event) => {
  const opener = (event.target as Element | null)?.closest?.<HTMLElement>("[data-consent-open]");
  if (!opener) return;
  event.preventDefault();
  requestConsentOpen(opener);
  for (const container of consentIslands()) void startIsland(container);
});

// Consent-gated measurement: a no-op until the visitor chooses "Allow".
instrument();
onPage();
// Documentation pages swap documents in place (Astro's ClientRouter): islands
// that left stop (their mounts release), and the new page's islands start.
document.addEventListener("astro:after-swap", stopDetachedIslands);
document.addEventListener("astro:page-load", onPage);
