/**
 * Server rendering of Effect UI for Astro pages (EFFECT_UI.md, "Patterns").
 *
 * Astro owns the document; Effect UI renders the UI inside it. `renderStatic`
 * turns a view into HTML at build time and ships no JavaScript: links,
 * buttons styled as links, badges, cards, tables, the wordmark.
 * `renderIsland` renders an interactive component with its state and props,
 * so `src/ui/client.ts` can hydrate it in the browser instead of rebuilding
 * it. `renderClientOnly` writes a placeholder that the browser replaces with a
 * fresh mount, for a component with nothing to render before JavaScript.
 *
 * Every render sits in a `[data-fluid]` container that adds no box of its own
 * (src/styles/fluid-theme.css).
 */
import { Html, HtmlServer } from "@effect/ui/html";
import type { View } from "@effect/ui";
import { Effect, Schema } from "effect";
import { ISLAND_LOADS, type IslandLoad } from "./islands.ts";

export type StaticView = (h: Html.H<never>) => View.Content<never>;

/** Comments that only matter to hydration; static markup drops them. */
const HYDRATION_MARKERS = /<!--[^>]*-->/g;

export type StaticOptions = {
  /** Wrap in a `<span>` instead of a `<div>`, for phrasing content (inside a link or a span). */
  readonly inline?: boolean;
};

/**
 * A view as static HTML. `name` labels the render; the markup works without
 * JavaScript and nothing hydrates it.
 */
export async function renderStatic(name: string, view: StaticView, options: StaticOptions = {}): Promise<string> {
  // A fresh definition per call: the view closes over this call's content.
  const component = Html.component({ name, model: Schema.Struct({}), message: Schema.Never }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => (options.inline ? h.span : h.div).attr("data-fluid", name).children(view(h)),
  });
  const rendered = await Effect.runPromise(HtmlServer.renderToHtml(component, {}, { budget: 0, static: true }));
  return rendered.html.replace(HYDRATION_MARKERS, "");
}

let islandKeys = 0;

/** Render options for one island: a unique key, its props for the client, no waiting. */
export function islandOptions(name: string) {
  return { budget: 0, key: `${name}-${++islandKeys}`, static: true, includeProps: true } as const;
}

export type IslandOptions = {
  /** When src/ui/client.ts starts the island (src/ui/islands.ts). Default `eager`. */
  readonly load?: IslandLoad;
  /** Wrap in a `<span>` instead of a `<div>`, for phrasing content. */
  readonly inline?: boolean;
};

const ISLAND_NAME = /^[A-Z][A-Za-z0-9]*$/;

function container(name: string, options: IslandOptions, extra: string, inner: string, state: string) {
  if (!ISLAND_NAME.test(name)) throw new Error(`Island name "${name}" must be PascalCase (src/ui/islands/${name}.island.ts)`);
  const load = options.load ?? "eager";
  if (!ISLAND_LOADS.includes(load)) throw new Error(`Island ${name}: unknown load "${load}"`);
  const tag = options.inline ? "span" : "div";
  const loadAttr = load === "eager" ? "" : ` data-fluid-load="${load}"`;
  return `<${tag} data-fluid data-fluid-island="${name}"${loadAttr}${extra}>${inner}</${tag}><script type="application/json" data-fluid-state>${state}</script>`;
}

/**
 * An island's server render, wrapped for `src/ui/client.ts`: the container
 * names the island (its entry is `src/ui/islands/<name>.island.ts`) and the
 * state that follows it is what hydration adopts.
 */
export async function renderIsland(
  name: string,
  render: Effect.Effect<HtmlServer.Rendered<unknown>>,
  options: IslandOptions = {},
): Promise<string> {
  const rendered = await Effect.runPromise(render);
  return container(name, options, "", rendered.html, HtmlServer.serializeState(rendered.state));
}

/**
 * A client-only island: `fallback` (static HTML, the no-JavaScript and
 * before-load content) stands in its place, and the browser mounts the
 * component fresh over it when the island starts. Use it for a component
 * whose first frame needs the browser (a WebGPU canvas, a terminal emulator);
 * prefer `renderIsland` whenever the server can draw the first frame.
 */
export function renderClientOnly<Props>(
  name: string,
  component: { readonly props: Schema.Codec<Props, any> },
  props: Props,
  options: IslandOptions & { readonly fallback?: string } = {},
): string {
  const encoded = Schema.encodeSync(Schema.toCodecJson(component.props))(props);
  const state = HtmlServer.serializeState({ "~props": encoded } as never);
  return container(name, options, " data-fluid-client-only", options.fallback ?? "", state);
}
