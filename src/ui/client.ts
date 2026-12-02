/**
 * The browser entry for Effect UI islands. Every `[data-fluid-island]` that
 * src/ui/render.ts wrote starts with its own entry
 * in its feature folder, so a page downloads only the islands it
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
import { scheduleIslands, stopDetachedIslands } from "./island-loader.ts";
import { wireConsent, startConsentIfUndecided } from "../features/consent/browser.ts";

function onPage() {
  stopDetachedIslands();
  scheduleIslands();
  startConsentIfUndecided();
}

wireConsent();
onPage();
// Documentation pages swap documents in place (Astro's ClientRouter): islands
// that left stop (their mounts release), and the new page's islands start.
document.addEventListener("astro:after-swap", stopDetachedIslands);
document.addEventListener("astro:page-load", onPage);
