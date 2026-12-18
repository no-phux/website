import type { APIRoute } from "astro";
import { PLAYGROUND } from "../features/playground/scenario";
import { SITE } from "../lib/site";

export const GET: APIRoute = () =>
  Response.json({
    version: 2,
    scenario: "local-waveforms",
    url: new URL(PLAYGROUND.path, SITE.url).href,
    description: PLAYGROUND.description,
    runtime: "browser",
    engine: "phux-core + phux-client-core (WebAssembly), Psychoscript (Web Worker)",
    interface: {
      javascript: { object: "window.phuxDemo", methods: ["snapshot()", "act(action)"] },
      webmcp: PLAYGROUND.tools,
      actions: PLAYGROUND.actions,
    },
  });
