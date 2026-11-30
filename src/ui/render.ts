/**
 * Server rendering of Effect UI for Astro pages.
 *
 * Astro owns the document; Effect UI renders the UI inside it. `renderStatic`
 * turns a Fluid view into HTML at build time and ships no JavaScript: links,
 * buttons styled as links, badges, cards and tables. `renderIsland` renders an
 * interactive component with its state and props, so `src/ui/client.ts` can
 * hydrate it in the browser instead of rebuilding it.
 *
 * Every render sits in a `[data-fluid]` container that adds no box of its own
 * (src/styles/fluid-theme.css).
 */
import { Html, HtmlServer } from "@effect/ui/html";
import type { View } from "@effect/ui";
import { Effect, Schema } from "effect";
import type { IslandName } from "./islands.ts";

export type StaticView = (h: Html.H<never>) => View.Content<never>;

/** Comments that only matter to hydration; static markup drops them. */
const HYDRATION_MARKERS = /<!--[^>]*-->/g;

/**
 * A Fluid view as static HTML. `name` labels the render; the markup works
 * without JavaScript and nothing hydrates it.
 */
export async function renderStatic(name: string, view: StaticView): Promise<string> {
  // A fresh definition per call: the view closes over this call's content.
  const component = Html.component({ name, model: Schema.Struct({}), message: Schema.Never }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => h.div.attr("data-fluid", name).children(view(h)),
  });
  const rendered = await Effect.runPromise(HtmlServer.renderToHtml(component, {}, { budget: 0, static: true }));
  return rendered.html.replace(HYDRATION_MARKERS, "");
}

let islandKeys = 0;

/** Render options for one island: a unique key, its props for the client, no waiting. */
export function islandOptions(name: IslandName) {
  return { budget: 0, key: `${name}-${++islandKeys}`, static: true, includeProps: true } as const;
}

/**
 * An island's server render, wrapped for `src/ui/client.ts`: the container
 * names the island and the state that follows it is what hydration adopts.
 */
export async function renderIsland(
  name: IslandName,
  render: Effect.Effect<HtmlServer.Rendered<unknown>>,
): Promise<string> {
  const rendered = await Effect.runPromise(render);
  const state = HtmlServer.serializeState(rendered.state);
  return `<div data-fluid data-fluid-island="${name}">${rendered.html}</div><script type="application/json" data-fluid-state>${state}</script>`;
}
