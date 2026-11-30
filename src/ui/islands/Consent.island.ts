/** The analytics consent card (consent.ts). Started by src/ui/client.ts, never on its own. */
import { defineIsland } from "../island.ts";
import { Consent, consentBrowserLayer } from "./consent.ts";

export default defineIsland(Consent, consentBrowserLayer);
