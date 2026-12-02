/** The analytics consent card (consent.ts). Started by src/ui/client.ts, never on its own. */
import { defineIsland } from "../../ui/island.ts";
import { Consent, consentBrowserLayer } from "./card.ts";

export default defineIsland(Consent, consentBrowserLayer);
