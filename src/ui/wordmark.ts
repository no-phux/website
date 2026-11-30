/**
 * The PHUX wordmark as an Effect UI view: the release's mono artwork, not a
 * font (the fox stays a separate brand mark). Use `Wordmark(h, ...)` inside a
 * component's view, and `wordmarkHtml(...)` in Astro frontmatter, which
 * renders the same view to static HTML.
 */
import type { Html } from "@effect/ui/html";
import { monoWordmarkUrl } from "../lib/brand.ts";
import { renderStatic } from "./render.ts";
import "./wordmark.css";

export type WordmarkOptions = {
  /** Inside a link or label that already names PHUX: hidden from assistive tech. */
  readonly decorative?: boolean;
};

export function Wordmark<M>(h: Html.H<M>, options: WordmarkOptions = {}) {
  const source = monoWordmarkUrl();
  const decorative = options.decorative === true;
  return h.span
    .class("phux-wordmark phux-wordmark-art")
    .attrs({
      role: decorative ? undefined : "img",
      "aria-label": decorative ? undefined : "PHUX",
      "aria-hidden": decorative ? "true" : undefined,
    })
    .style({ "--wordmark-source": `url("${source}")` })
    .children(h.img.attrs({ src: source, alt: "", "aria-hidden": "true" }));
}

const rendered = new Map<boolean, Promise<string>>();

/** The wordmark as static HTML for an Astro page (inline: safe inside links and spans). */
export function wordmarkHtml(options: WordmarkOptions = {}): Promise<string> {
  const decorative = options.decorative === true;
  let html = rendered.get(decorative);
  if (!html) {
    html = renderStatic("Wordmark", (h) => Wordmark(h, { decorative }), { inline: true });
    rendered.set(decorative, html);
  }
  return html;
}
