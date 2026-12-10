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

/** The overview above the agent handoff: pitch, actions, first run, the model, guides. */
export function OverviewLead<M>(h: Html.H<M>) {
  return h.div.class("contents").children(
    h.section.class("overview-pitch").children(h.p.children(OVERVIEW.pitch.text)),
    h.div
      .class("overview-actions")
      .children(
        h.a.class("overview-primary").attr("href", "/installation").children("Install phux ", arrow(h, "→")),
        h.a.attr("href", `${SITE.url}/#live-workspace`).children("Try in your browser ", arrow(h, "↗")),
        h.a.attr("href", "#use-an-agent").children("Use with an agent ", arrow(h, "↓")),
      ),
    h.section
      .class("overview-first-run")
      .attr("aria-labelledby", "try-it")
      .children(
        h.div
          .class("overview-first-run-heading")
          .children(h.h2.id("try-it").children("Try it"), h.a.attr("href", "/getting-started").children("Full quickstart →")),
        h.ol
          .class("overview-first-run-steps")
          .children(
            OVERVIEW.firstRun.map(({ label, action, detail }) =>
              h.li.children(h.span.class("overview-step-label").children(label), h.code.children(action), h.span.children(detail)),
            ),
          ),
        h.p
          .class("overview-first-run-result")
          .children(OVERVIEW.continuity, " ", h.a.attr("href", "/concepts#what-survives-what").children("Continuity details →")),
      ),
    h.section
      .attr("aria-labelledby", "the-model")
      .children(
        h.h2.id("the-model").children("The model"),
        h.figure
          .class("overview-model")
          .attr("aria-labelledby", "overview-model-caption")
          .children(
            h.div
              .class("overview-model-server")
              .children(
                h.strong.children("Server"),
                h.div
                  .class("overview-model-sessions")
                  .children(
                    h.div
                      .class("overview-model-session")
                      .children(
                        h.strong.children("Session"),
                        h.div
                          .class("overview-model-resource")
                          .children(h.strong.children("Resource · terminal"), h.span.children("shell + output")),
                      ),
                    h.div
                      .class("overview-model-intake")
                      .children(h.strong.children("Intake · session"), h.span.children("Work without a destination")),
                  ),
              ),
            h.div
              .class("overview-model-clients")
              .children(
                h.span.children(h.strong.children("View · TUI pane")),
                h.span.children(h.strong.children("View · desktop tile")),
                h.span.children(h.strong.children("Agent · read / type")),
              ),
            h.figcaption.id("overview-model-caption").children(OVERVIEW.model, " ", h.a.attr("href", "/concepts").children("Full model →")),
          ),
      ),
    h.section
      .attr("aria-labelledby", "guides")
      .children(
        h.h2.id("guides").children("Guides"),
        h.div
          .class("overview-paths")
          .children(
            OVERVIEW.paths.map(({ href, title, text }) =>
              h.a.attr("href", href).children(h.h3.children(title, " ", arrow(h, "→")), h.p.children(text)),
            ),
          ),
      ),
  );
}

const REFERENCE: ReadonlyArray<readonly [string, string]> = [
  ["/concepts", "Core concepts"],
  ["/reference", "CLI and configuration"],
  ["/protocol", "Wire protocol"],
  ["/architecture", "Architecture"],
  ["/clients", "Clients and embedding"],
  ["/terminal-mcp#docs-mcp-server", "Docs MCP (read-only)"],
  ["/troubleshooting", "Troubleshooting"],
  ["/docs", "All documentation"],
];

/** The overview's closing reference links, after the agent handoff. */
export function OverviewReference<M>(h: Html.H<M>) {
  return h.section
    .class("overview-reference")
    .attr("aria-labelledby", "reference")
    .children(
      h.div.children(h.h2.id("reference").children("Reference")),
      h.div.class("overview-reference-links").children(REFERENCE.map(([href, label]) => h.a.attr("href", href).children(label))),
    );
}
