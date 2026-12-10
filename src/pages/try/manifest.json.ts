import type { APIRoute } from "astro";
import { PLAYGROUND } from "../../features/playground/scenario";
import { SITE } from "../../lib/site";

export const GET: APIRoute = () => Response.json({
  version: 1,
  scenario: "human-and-agent-panes",
  url: new URL(PLAYGROUND.path, SITE.url).href,
  description: PLAYGROUND.description,
  runtime: "browser",
  simulated: true,
  interface: {
    javascript: { object: "window.phuxDemo", methods: ["snapshot()", "act(action)"] },
    webmcp: PLAYGROUND.tools,
    actions: PLAYGROUND.actions,
  },
});
