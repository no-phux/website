/**
 * Server renders of the documentation reader for Astro frontmatter
 * (src/features/docs/reader/Reader.astro, src/pages/overview.astro): the chrome
 * island, the page actions, the code copy controls, the footer and the
 * overview. Kept apart from the island modules so browser bundles never take
 * in the server renderer. No Command runs on the server, so each render
 * stubs its Commands.
 */
import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import type { Root } from "fumadocs-core/page-tree";
import { AGENT_START, OVERVIEW, SITE } from "../../../lib/site.ts";
import { islandOptions, renderIsland, renderStatic } from "../../../ui/render.ts";
import { DocsAgentStart } from "./agent-start.ts";
import { DocsCodeCopy } from "./code-copy.ts";
import { DocsPageActions } from "./page-actions.ts";
import { ApplyReadingTheme, DocsReader, FocusSearchInput, OpenSearchResult, ReadEnvironment, SearchDocs } from "./reader.ts";
import { ALL_DOCS, MAIN_GROUPS } from "../../../lib/docs-groups.ts";
import { navGroups, neighbours, outline, readerGroups, type TocItem } from "./nav.ts";
import { INSTALL_SLOT, OverviewGuides, OverviewLead, ReaderFooter } from "./views.ts";
import { renderCopyCommand } from "../../install/server.ts";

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

const visibleGroups = (tree: Root, pathname: string) => readerGroups(navGroups(tree.children as never), pathname, MAIN_GROUPS, ALL_DOCS);

/**
 * The reader's chrome. It starts when the browser is idle; the docs layout
 * starts it at once for a search key or a press on its search or menu button.
 */
export function renderReaderChrome({ tree, pathname, toc }: ReaderChrome): Promise<string> {
  const props = {
    groups: visibleGroups(tree, pathname),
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

/** Previous and next on the page's path (nav.ts `neighbours`), then the page's meta. */
export function renderReaderFooter(options: { tree: Root; pathname: string; stability: string; wire: string }): Promise<string> {
  const { previous, next } = neighbours(visibleGroups(options.tree, options.pathname), options.pathname, MAIN_GROUPS);
  return renderStatic("ReaderFooter", (h) =>
    ReaderFooter(h, { previous, next, stability: options.stability, wire: options.wire }),
  );
}

/**
 * The docs home's body: static, with the install command's copy control and
 * the agent handoff as islands. Both are eager: their Copy buttons are visible
 * from the first paint, and the page loads the runtime for the page actions
 * anyway, so a press never lands before they listen (Safari has no idle
 * callback to wait on).
 */
export async function renderOverview(): Promise<string> {
  const lead = await renderStatic("OverviewLead", (h) => OverviewLead(h));
  const install = await renderCopyCommand({ id: "overview-install", value: OVERVIEW.install, accessibleLabel: "Copy install command" });
  const guides = await renderStatic("OverviewGuides", (h) => OverviewGuides(h));
  const agent = await renderIsland(
    "DocsAgentStart",
    HtmlServer.renderToHtml(
      DocsAgentStart,
      { prompt: AGENT_START.prompt },
      islandOptions("DocsAgentStart"),
    ),
  );
  return `<div class="docs-overview">${lead.replace(INSTALL_SLOT, install)}${guides}${agent}</div>`;
}
