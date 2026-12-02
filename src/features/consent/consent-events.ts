/** Sent on the document by any "Privacy choices" control; the consent island reopens. */
export const CONSENT_OPEN_EVENT = "phux:consent-open";

let pendingOpen = false;
let opener: HTMLElement | null = null;

/**
 * Asks the consent card to open. The island may not be running yet (it starts
 * on demand, src/ui/client.ts), so the request is also left for its first read.
 * The control that asked is where focus returns when the card closes.
 */
export function requestConsentOpen(from: HTMLElement | null = null) {
  pendingOpen = true;
  opener = from;
  document.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
}

/**
 * Gives focus back when the card closes: to the "Privacy choices" control that
 * opened it, or else to the page's main region, never to <body>.
 */
export function returnConsentFocus() {
  const from = opener;
  opener = null;
  if (from?.isConnected) {
    from.focus();
    return;
  }
  const main = document.getElementById("main") ?? document.getElementById("docs-main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  main.focus({ preventScroll: true });
}

/** Reads and clears a reopen request made before the island was listening. */
export function takeConsentOpen(): boolean {
  const pending = pendingOpen;
  pendingOpen = false;
  return pending;
}
