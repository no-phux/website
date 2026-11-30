/** Sent on the document by any "Privacy choices" control; the consent island reopens. */
export const CONSENT_OPEN_EVENT = "phux:consent-open";

let pendingOpen = false;

/**
 * Asks the consent card to open. The island may not be running yet (it starts
 * on demand, src/ui/client.ts), so the request is also left for its first read.
 */
export function requestConsentOpen() {
  pendingOpen = true;
  document.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
}

/** Reads and clears a reopen request made before the island was listening. */
export function takeConsentOpen(): boolean {
  const pending = pendingOpen;
  pendingOpen = false;
  return pending;
}
