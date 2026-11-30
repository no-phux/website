/**
 * Server renders of the documentation reader for Astro frontmatter
 * (src/components/docs/Reader.astro, src/pages/overview.astro): the chrome
 * island, the page actions, the code copy controls, the footer and the
 * overview. Kept apart from the island modules so browser bundles never take
 * in the server renderer. No Command runs on the server, so each render
 * stubs its Commands.
 */
import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { findNeighbour, type Root } from "fumadocs-core/page-tree";
import { AGENT_START, SITE } from "../../lib/site.ts";
import { islandOptions, renderIsland, renderStatic } from "../render.ts";
import { DocsAgentStart } from "../islands/docs/agent-start.ts";
import { DocsCodeCopy } from "../islands/docs/code-copy.ts";
import { DocsPageActions } from "../islands/docs/page-actions.ts";
import { ApplyReadingTheme, DocsReader, FocusSearchInput, OpenSearchResult, ReadEnvironment, SearchDocs } from "../islands/docs/reader.ts";
import { navGroups, outline, type NavPage, type TocItem } from "./nav.ts";
import { OverviewLead, OverviewReference, ReaderFooter } from "./views.ts";

const readerServerLayer = Layer.mergeAll(
  ReadEnvironment.toLayer(() => Effect.never),
  SearchDocs.toLayer(() => Effect.never),
  OpenSearchResult.toLayer(() => Effect.void),
  FocusSearchInput.toLayer(() => Effect.void),
  ApplyReadingTheme.toLayer(() => Effect.void),
);

export interface ReaderChrome {
  readonly tree: Root;
  readonly pathname: string;
  readonly toc: ReadonlyArray<TocItem>;
}

/**
 * The reader's chrome. It starts when the browser is idle; the docs layout
 * starts it at once for a search key or a press on its search or menu button.
 */
export function renderReaderChrome({ tree, pathname, toc }: ReaderChrome): Promise<string> {
  const props = {
    groups: navGroups(tree.children as never),
    pathname,
    outline: outline(toc),
    anchors: toc.map((item) => item.url.replace(/^#/, "")),
    github: SITE.github,
    siteUrl: SITE.url,
    domain: SITE.domain,
  };
  return renderIsland(
    "DocsReader",
    HtmlServer.renderToHtml(DocsReader, props, islandOptions("DocsReader")).pipe(Effect.provide(readerServerLayer)),
    { load: "idle" },
  );
}

/** The actions beside the title: eager, so a press on Copy never lands before the island listens. */
export function renderPageActions(pathname: string, sourceUrl: string | undefined): Promise<string> {
  const props = { markdownUrl: `${pathname.replace(/\/$/, "")}.md`, sourceUrl: sourceUrl ?? null };
  return renderIsland("DocsPageActions", HtmlServer.renderToHtml(DocsPageActions, props, islandOptions("DocsPageActions")));
}

/** Copy controls for the article's code blocks, added once the browser is idle. */
export function renderCodeCopy(): Promise<string> {
  const props = { selector: "#docs-main .reader-prose pre" };
  return renderIsland("DocsCodeCopy", HtmlServer.renderToHtml(DocsCodeCopy, props, islandOptions("DocsCodeCopy")), { load: "idle" });
}

const asPage = (item: { name: unknown; url: string; external?: boolean | undefined } | undefined): NavPage | null =>
  item ? { name: String(item.name), url: item.url, external: item.external === true } : null;

/** Previous and next in the page tree, then the page's meta. */
export function renderReaderFooter(options: { tree: Root; pathname: string; stability: string; wire: string }): Promise<string> {
  const { previous, next } = findNeighbour(options.tree, options.pathname);
  return renderStatic("ReaderFooter", (h) =>
    ReaderFooter(h, { previous: asPage(previous), next: asPage(next), stability: options.stability, wire: options.wire }),
  );
}

/**
 * The overview's body: static, with the agent handoff as an island. The
 * handoff is eager like the page actions: its Copy button is visible from the
 * first paint, and the page loads the runtime for the actions anyway, so a
 * press never lands before it listens (Safari has no idle callback to wait on).
 */
export async function renderOverview(): Promise<string> {
  const lead = await renderStatic("OverviewLead", (h) => OverviewLead(h));
  const agent = await renderIsland(
    "DocsAgentStart",
    HtmlServer.renderToHtml(
      DocsAgentStart,
      { prompt: AGENT_START.prompt, searchText: AGENT_START.search.text, searchExample: AGENT_START.search.example },
      islandOptions("DocsAgentStart"),
    ),
  );
  const reference = await renderStatic("OverviewReference", (h) => OverviewReference(h));
  return `<div class="docs-overview">${lead}${agent}${reference}</div>`;
}
