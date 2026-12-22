/**
 * The documentation reader's static views: the page footer (previous and next,
 * then quiet meta) and the overview's body. Functions of `h`, rendered into
 * the Astro pages by src/features/docs/reader/render.ts; they need no JavaScript.
 */
import type { Html } from "@effect/ui/html";
import { OVERVIEW, SITE } from "../../../lib/site.ts";
import type { NavPage } from "./nav.ts";

export interface ReaderFooterOptions {
  readonly previous: NavPage | null;
  readonly next: NavPage | null;
  readonly stability: string;
  /** The wire version, on protocol pages. */
  readonly wire: string;
}

function Neighbour<M>(h: Html.H<M>, page: NavPage | null, rel: "prev" | "next") {
  if (!page) return h.span;
  return h.a
    .class(`reader-pager-${rel}`)
    .attrs({ href: page.url, rel })
    .children(h.span.children(rel === "prev" ? "Previous" : "Next"), page.name);
}

export function ReaderFooter<M>(h: Html.H<M>, options: ReaderFooterOptions) {
  return h.footer
    .class("reader-footer")
    .children(
      (options.previous || options.next) &&
        h.nav
          .class("reader-pager")
          .attr("aria-label", "Previous and next pages")
          .children(Neighbour(h, options.previous, "prev"), Neighbour(h, options.next, "next")),
      h.p
        .class("reader-meta")
        .children(
          options.stability !== "stable" && h.span.children(`${options.stability} document`),
          options.wire && h.span.children(`Wire ${options.wire}`),
          h.a.attr("href", `${SITE.url}/privacy`).children("Privacy"),
          h.a.attr("href", `${SITE.url}/support`).children("Support"),
          h.span.children("© 2026 no-phux"),
        ),
    );
}

const arrow = <M>(h: Html.H<M>, glyph: string) => h.span.attr("aria-hidden", "true").children(glyph);

/** The heading's old anchor, for links made before the page was rewritten. */
const was = <M>(h: Html.H<M>, id: string) => h.span.id(id);

/** Where the install command's copy control goes (render.ts puts the island there). */
export const INSTALL_SLOT = "overview-install-slot";

/** The docs home: the picture, the agent chooser, and the first four minutes. */
export function OverviewLead<M>(h: Html.H<M>) {
  const { picture } = OVERVIEW;
  return h.div.class("contents").children(
    h.figure
      .class("overview-picture")
      .children(
        h.img.attrs({ src: picture.src, alt: picture.alt, width: String(picture.width), height: String(picture.height), decoding: "async" }),
        h.figcaption.children(picture.caption),
      ),
    h.section
      .attr("aria-labelledby", "which-agent-do-you-run")
      .children(
        h.h2.id("which-agent-do-you-run").children("Which agent do you run?"),
        h.ul
          .class("overview-agents")
          .children(
            OVERVIEW.agents.map(({ href, name }) => h.li.children(h.a.attr("href", href).children(name, " ", arrow(h, "→")))),
            h.li.children(h.a.class("overview-agents-other").attr("href", "/other-agents").children("Something else ", arrow(h, "→"))),
          ),
      ),
    h.section
      .attr("aria-labelledby", "new-here-two-minutes")
      .children(
        h.h2.id("new-here-two-minutes").children(was(h, "try-it"), was(h, "the-model"), "New here? Two minutes."),
        h.div
          .class("overview-first-run")
          .children(
            h.div.class("overview-install").children(INSTALL_SLOT),
            h.ol
              .class("overview-first-run-steps")
              .children(
                OVERVIEW.firstRun.map(({ label, action, detail }) =>
                  h.li.children(h.span.class("overview-step-label").children(label), h.code.children(action), h.span.children(detail)),
                ),
              ),
          ),
        h.p
          .class("overview-first-run-result")
          .children(OVERVIEW.continuity, " ", h.a.attr("href", "/getting-started").children("Walk through it")),
      ),
  );
}

/** The docs home's next steps, and the way to everything else. */
export function OverviewGuides<M>(h: Html.H<M>) {
  return h.section
    .attr("aria-labelledby", "then-try")
    .children(
      h.h2.id("then-try").children(was(h, "guides"), "Then try"),
      h.div
        .class("overview-paths")
        .children(
          OVERVIEW.paths.map(({ href, title, text }) =>
            h.a.attr("href", href).children(h.h3.children(title, " ", arrow(h, "→")), h.p.children(text)),
          ),
        ),
      h.p
        .class("overview-everything")
        .id("reference")
        .children("After something exact? Press ", h.kbd.children("/"), " to search, or browse ", h.a.attr("href", "/docs").children("all the docs"), "."),
    );
}
