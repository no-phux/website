import { startIsland } from "../../ui/island-loader.ts";
import { requestConsentOpen } from "./consent-events.ts";
import { consentState, instrument } from "./consent.ts";

function startConsent() {
  for (const container of document.querySelectorAll<HTMLElement>('[data-fluid-island="Consent"]')) {
    void startIsland(container);
  }
}

export function startConsentIfUndecided() {
  // Keep the screening uninterrupted. Opt-in remains available in the footer.
  if (document.querySelector(".blood .world")) return;
  if (consentState() !== null) return;
  if ("requestIdleCallback" in window) requestIdleCallback(startConsent, { timeout: 2000 });
  else setTimeout(startConsent, 200);
}

/** Privacy choices controls work even before the consent card has loaded. */
export function wireConsent() {
  document.addEventListener("click", (event) => {
    const opener = (event.target as Element | null)?.closest?.<HTMLElement>("[data-consent-open]");
    if (!opener) return;
    event.preventDefault();
    requestConsentOpen(opener);
    startConsent();
  });
  instrument();
}
