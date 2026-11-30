/**
 * The documentation reader's chrome as an Effect UI island: the narrow top
 * bar, the sidebar (navigation with the active page's scroll-spied outline,
 * reading theme, links), the narrow-screen navigation drawer, and search over
 * the static index in Fluid's command menu. The article itself is Astro's
 * static HTML beside it (src/components/docs/Reader.astro).
 *
 * Every link is a real anchor, so the server render reads and navigates
 * without JavaScript. The island starts when the browser is idle; the search
 * keys and the search and menu buttons work from first paint, because the
 * docs layout hears them and asks the reader (reader-events.ts), starting it
 * at once if it has not started.
 */
import { Command, Mount, UiSchema } from "@effect/ui";
import { Dialog } from "@effect/ui-kit";
import { DialogTrigger } from "@effect/ui-kit/Dialog";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import { Button } from "../../../vendor/effect-ui/fluid/button.ts";
import { CommandMenuDialog } from "../../../vendor/effect-ui/fluid/command-menu-dialog.ts";
import { CommandMenuFooter, CommandMenuShortcut } from "../../../vendor/effect-ui/fluid/command-menu-parts.ts";
import { cn } from "../../../vendor/effect-ui/fluid/lib/utils.ts";
import { CloseIcon, HashIcon, MenuIcon, SearchIcon } from "../../docs/icons.ts";
import { NavGroup, NavNode, NavPage, TocItem, samePath } from "../../docs/nav.ts";
import { Wordmark } from "../../wordmark.ts";
import { READER_REQUEST_EVENT, takeReaderRequest, type ReaderRequest } from "./reader-events.ts";
import { TrackActiveHeading } from "./outline-spy.ts";
import { SearchHit, plainText, segments } from "./search.ts";

export const ReadingTheme = Schema.Literals(["system", "light", "dark"]);
export type ReadingTheme = typeof ReadingTheme.Type;

export const DocsReaderProps = Schema.Struct({
  groups: Schema.Array(NavGroup),
  pathname: Schema.String,
  /** The sidebar outline of the active page (nav.ts `outline`). */
  outline: Schema.Array(TocItem),
  /** Every anchored heading of the page, H2 to H4: what the scroll spy watches. */
  anchors: Schema.Array(Schema.String),
  github: Schema.String,
  siteUrl: Schema.String,
  domain: Schema.String,
});
export type DocsReaderProps = typeof DocsReaderProps.Type;

const Request = Schema.Struct({ open: Schema.Literals(["search", "navigation"]), trigger: Schema.NullOr(Schema.String) });
const SearchStatus = Schema.Literals(["idle", "loading", "ready", "error"]);

const DocsReaderMessage = UiSchema.TaggedEnum({
  CompletedReadEnvironment: { theme: ReadingTheme, mac: Schema.Boolean, request: Schema.NullOr(Request) },
  RequestedReader: { request: Request },
  RequestedCloseNavigation: {},
  ClickedNavigationLink: {},
  RequestedCloseSearch: {},
  RequestedSearchQuery: { query: Schema.String },
  PickedSearchResult: { id: Schema.String },
  CompletedSearchDocs: { query: Schema.String, hits: Schema.Array(SearchHit) },
  FailedSearchDocs: { query: Schema.String },
  ClickedRetrySearch: {},
  ChangedReadingTheme: { theme: ReadingTheme },
  ChangedActiveHeading: { id: Schema.NullOr(Schema.String) },
});
type DocsReaderMessage = typeof DocsReaderMessage.Type;

/** Reads the visitor's reading theme, platform, and any request made before the reader listened. */
export class ReadEnvironment extends Command.Service<ReadEnvironment>()("docs/ReadEnvironment", {
  args: {},
  success: DocsReaderMessage,
}) {}

/** Searches the static index, after a short pause; a newer search replaces it. */
export class SearchDocs extends Command.Service<SearchDocs>()("docs/SearchDocs", {
  args: { query: Schema.String, attempt: Schema.Number },
  success: DocsReaderMessage,
  mode: "switch",
}) {}

/** Follows a search result through Astro's client router. */
export class OpenSearchResult extends Command.Service<OpenSearchResult>()("docs/OpenSearchResult", {
  args: { url: Schema.String },
}) {}

/** Stores and applies a reading theme (localStorage `theme`, the `.dark`/`.light` class on <html>). */
export class ApplyReadingTheme extends Command.Service<ApplyReadingTheme>()("docs/ApplyReadingTheme", {
  args: { theme: ReadingTheme },
}) {}

const DocsReaderDef = Html.component({
  name: "DocsReader",
  props: DocsReaderProps,
  model: Schema.Struct({
    drawer: Schema.Boolean,
    search: Schema.Boolean,
    query: Schema.String,
    hits: Schema.Array(SearchHit),
    status: SearchStatus,
    attempt: Schema.Number,
    theme: ReadingTheme,
    /**
     * The visitor picked a theme in this page. A pick made while the reader
     * was still starting arrives before the stored theme is read, and wins.
     */
    themePicked: Schema.Boolean,
    mac: Schema.Boolean,
    /** The button that opened the open dialog, which focus returns to. */
    trigger: Schema.NullOr(Schema.String),
    active: Schema.NullOr(Schema.String),
  }),
  message: DocsReaderMessage,
  // Back and forward land on a fresh page: no dialog or query carries over.
  restore: false,
});
type Model = typeof DocsReaderDef.model.Type;

function opened(model: Model, { open, trigger }: ReaderRequest): Partial<Model> {
  // Opening search closes the drawer first, as the reader always has.
  if (open === "search") return model.search ? {} : { search: true, drawer: false, trigger };
  return model.search || model.drawer ? {} : { drawer: true, trigger };
}

/** The dialogs' ids, which their triggers point at (ui-kit's DialogTrigger). */
const NAVIGATION_DIALOG = "docs-navigation";
const SEARCH_DIALOG = "docs-search-dialog";
const MENU_BUTTON = "docs-menu-button";
const SEARCH_PILL = "docs-search-sidebar";
const SEARCH_BUTTON = "docs-search-bar";

const runSearch = (query: string, attempt: number) => SearchDocs.make({ query, attempt });

const Brand = DocsReaderDef.fragment((h) =>
  h.a
    .class("reader-brand")
    .attrs({ href: "/overview", "aria-label": "PHUX docs" })
    .children(Wordmark(h, { decorative: true }), " ", h.span.children("docs")),
);

/**
 * A button that opens one of the reader's dialogs, which gives focus back to
 * it on close. Before the reader runs, the docs layout hears the same press
 * (`data-docs-search`, `data-docs-menu`).
 */
const Trigger = DocsReaderDef.fragment(
  (h, model: Model, id: string, open: "search" | "navigation", button: ReturnType<typeof Button<DocsReaderMessage>>) =>
    DialogTrigger(h, {
      element: button.id(id).attr(open === "search" ? "data-docs-search" : "data-docs-menu", ""),
      props: {
        open: (open === "search" ? model.search : model.drawer) && model.trigger === id,
        popupId: open === "search" ? SEARCH_DIALOG : NAVIGATION_DIALOG,
      },
      onPress: DocsReaderMessage.RequestedReader({ request: { open, trigger: id } }),
    }),
);

const SearchPill = DocsReaderDef.fragment((h, model: Model) =>
  Trigger(
    h,
    model,
    SEARCH_PILL,
    "search",
    Button(h, {
      variant: "tertiary",
      leadingIcon: SearchIcon(h),
      shortcut: model.mac ? "⌘K" : ["Ctrl", "K"],
      className: "reader-search-button",
      ariaLabel: "Search documentation",
      children: [h.span.class("reader-search-label").children("Search")],
    }),
  ),
);

const SearchIconButton = DocsReaderDef.fragment((h, model: Model) =>
  Trigger(
    h,
    model,
    SEARCH_BUTTON,
    "search",
    Button(h, {
      variant: "ghost",
      buttonSize: "icon",
      className: "reader-icon-button",
      ariaLabel: "Search documentation",
      children: [SearchIcon(h)],
    }),
  ),
);

type Place = "sidebar" | "drawer";

/** Following a link in the drawer closes it, as the page underneath changes or scrolls. */
const followed = (place: Place) => (place === "drawer" ? DocsReaderMessage.ClickedNavigationLink() : undefined);

const OutlineList = DocsReaderDef.fragment((h, model: Model, place: Place) =>
  h.ul
    .class("reader-outline")
    .attr("aria-label", "On this page")
    .onMount(
      TrackActiveHeading({ anchors: h.props.anchors, active: model.active }).pipe(
        Mount.map((id) => DocsReaderMessage.ChangedActiveHeading({ id })),
      ),
    )
    .children(
      h.props.outline.map((item) =>
        h.li
          .key(item.url)
          .attr("data-depth", String(item.depth))
          .children(
            h.a
              .class("reader-outline-link")
              .attrs({ href: item.url, "data-active": String(item.url === `#${model.active}`) })
              .on("click", () => followed(place))
              .children(item.title),
          ),
      ),
    ),
);

const PageLink = DocsReaderDef.fragment((h, page: NavPage, model: Model, place: Place) => {
  const active = samePath(page.url, h.props.pathname);
  return h.li
    .key(page.url)
    .children(
      h.a
        .class("reader-nav-link")
        .attrs({
          href: page.url,
          "aria-current": active ? "page" : undefined,
          "data-active": String(active),
          target: page.external ? "_blank" : undefined,
          rel: page.external ? "noopener noreferrer" : undefined,
        })
        .on("click", () => followed(place))
        .children(page.name),
      active && h.props.outline.length > 0 && OutlineList(h, model, place),
    );
});

const NavTree = DocsReaderDef.fragment((h, nodes: ReadonlyArray<NavNode>, model: Model, place: Place): ReturnType<typeof PageLink>[] =>
  nodes.map((node) =>
    node.kind === "page"
      ? PageLink(h, node, model, place)
      : h.li
          .key(`folder:${node.name}`)
          .class("reader-nav-folder")
          .children(
            node.index
              ? PageLink(h, node.index, model, place)
              : h.span.class("reader-nav-folder-name").children(node.name),
            h.ul.children(NavTree(h, node.children, model, place)),
          ),
  ),
);

const Navigation = DocsReaderDef.fragment((h, model: Model, place: Place) =>
  h.nav
    .attr("aria-label", "Documentation")
    .children(
      h.div
        .class("reader-nav")
        .children(
          h.props.groups.map((group, index) => {
            const id = `reader-nav-${place}-${index}`;
            return h.section
              .key(id)
              .class("reader-nav-group")
              .children(
                group.label !== null && h.p.class("reader-nav-label").id(id).children(group.label),
                h.ul.attr("aria-labelledby", group.label !== null ? id : undefined).children(NavTree(h, group.nodes, model, place)),
              );
          }),
        ),
    ),
);

const THEMES: ReadonlyArray<readonly [ReadingTheme, string]> = [
  ["system", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
];

const SidebarFoot = DocsReaderDef.fragment((h, model: Model) =>
  h.div
    .class("reader-sidebar-foot")
    .children(
      h.label
        .class("reader-theme")
        .children(
          h.span.children("Theme"),
          h.select
            .attr("aria-label", "Reading theme")
            .on("change", ({ value }) =>
              Schema.is(ReadingTheme)(value) ? DocsReaderMessage.ChangedReadingTheme({ theme: value }) : undefined,
            )
            .children(
              THEMES.map(([value, label]) =>
                h.option.key(value).attr("value", value).selected(model.theme === value).children(label),
              ),
            ),
        ),
      h.p.children(
        h.a.attr("href", "/llms.txt").children("llms.txt"),
        h.a.attrs({ href: h.props.github, target: "_blank", rel: "noopener noreferrer" }).children("GitHub"),
        h.a.attr("href", h.props.siteUrl).children(h.props.domain),
      ),
    ),
);

const Drawer = DocsReaderDef.fragment((h, model: Model) =>
  Dialog(h, {
    key: "navigation",
    props: { open: model.drawer, id: NAVIGATION_DIALOG },
    onEmit: (event) => (event._tag === "RequestedClose" ? DocsReaderMessage.RequestedCloseNavigation() : undefined),
    view: (dialog) =>
      h.div.class("contents").children(
        dialog.portal(h.dialog)?.class("reader-drawer").attr("aria-label", "Documentation navigation").children(
        dialog.backdrop(h.div)?.class("reader-drawer-backdrop"),
        dialog
          .popup(h.div)
          .class("reader-drawer-panel")
          .attrs({ "data-reader-scroll": "", "aria-label": "Documentation navigation" })
          .children(
            h.div
              .class("reader-drawer-head")
              .children(
                dialog
                  .initialFocus(dialog.close(h.button))
                  .class("reader-icon-button reader-drawer-close")
                  .attrs({ type: "button", "aria-label": "Close navigation" })
                  .children(CloseIcon(h)),
              ),
            Navigation(h, model, "drawer"),
            SidebarFoot(h, model),
          ),
        ),
      ),
  }),
);

const ResultLabel = DocsReaderDef.fragment((h, hit: SearchHit) =>
  h.span
    .class(cn("reader-search-hit", `reader-search-hit-${hit.type}`))
    .children(
      hit.type === "page" &&
        hit.breadcrumbs.length > 0 &&
        h.span
          .class("reader-search-crumbs")
          .children(hit.breadcrumbs.map((crumb, index) => h.span.key(`${index}`).children(crumb))),
      h.span
        .class("reader-search-text")
        .children(
          hit.type === "heading" && h.span.class("reader-search-icon").children(HashIcon(h)),
          segments(hit.content).map((segment, index) => {
            const code = segment.code ? h.code.children(segment.text) : segment.text;
            const text = segment.strong ? h.strong.children(code) : code;
            return segment.mark ? h.mark.key(`${index}`).children(text) : h.span.key(`${index}`).children(text);
          }),
        ),
    ),
);

const Search = DocsReaderDef.fragment((h, model: Model) => {
  const byId = new Map<string, SearchHit>(model.hits.map((hit) => [hit.id, hit]));
  const empty =
    model.query.trim() === "" ? "" : model.status === "loading" && model.hits.length === 0 ? "Searching…" : "No results found";
  return CommandMenuDialog(h, {
    key: "search",
    title: "Search documentation",
    description: "Search every page and section of the phux documentation.",
    panelClassName: "reader-search",
    props: { open: model.search, id: SEARCH_DIALOG },
    onEmit: (event) => (event._tag === "RequestedClose" ? DocsReaderMessage.RequestedCloseSearch() : undefined),
    menu: {
      props: {
        id: "docs-search",
        query: model.query,
        items: model.status === "error" ? [] : model.hits.map((hit) => ({ value: hit.id, label: plainText(hit.content) })),
      },
      ariaLabel: "Search documentation",
      placeholder: "Search",
      emptyText: empty,
      mac: model.mac,
      filter: () => true,
      onEmit: (event) => {
        if (event._tag === "RequestedInputValue") return DocsReaderMessage.RequestedSearchQuery({ query: event.inputValue });
        if (event._tag === "Picked" && typeof event.value === "string") return DocsReaderMessage.PickedSearchResult({ id: event.value });
        return undefined;
      },
      renderItemLabel: (item) => {
        const hit = byId.get(item.value);
        return hit ? ResultLabel(h, hit) : h.span.children(item.label);
      },
      header:
        model.status === "error" && model.query.trim() !== ""
          ? h.div
              .class("docs-search-error")
              .children(
                h.p.attr("role", "alert").children("Search could not load. Check your connection and try again."),
                Button(h, { variant: "tertiary", children: ["Try again"], onPress: DocsReaderMessage.ClickedRetrySearch() }),
                h.a.attr("href", "/docs").children("Browse all documentation"),
              )
          : undefined,
      footer: h.div.class("reader-search-foot").children(
        CommandMenuFooter(h, {
          mac: model.mac,
          hints: [
            { label: "Select", keys: ["up", "down"] },
            { label: "Open", keys: "enter" },
          ],
        }),
        // A named control, not only a key hint: touch and screen-reader
        // readers have no Esc key.
        h.button
          .class("reader-search-close")
          .attrs({ type: "button", "aria-label": "Close search" })
          .on("click", DocsReaderMessage.RequestedCloseSearch())
          .children(h.span.attr("aria-hidden", "true").children("Close"), CommandMenuShortcut(h, { keys: "esc", mac: model.mac, className: "ml-0" })),
      ),
    },
  });
});

export const DocsReader = DocsReaderDef.make({
  init: ($) =>
    $.set({
      drawer: false,
      search: false,
      query: "",
      hits: [],
      status: "idle",
      attempt: 0,
      theme: "system",
      themePicked: false,
      mac: true,
      trigger: null,
      active: null,
    }).run(ReadEnvironment.make({})),
  update: {
    CompletedReadEnvironment: ($, { theme, mac, request }) =>
      $.evolve({ theme: $.model.themePicked ? $.model.theme : theme, mac, ...(request === null ? {} : opened($.model, request)) }),
    RequestedReader: ($, { request }) => $.evolve(opened($.model, request)),
    RequestedCloseNavigation: ($) => $.evolve({ drawer: false }),
    ClickedNavigationLink: ($) => $.evolve({ drawer: false }),
    RequestedCloseSearch: ($) => $.evolve({ search: false }),
    RequestedSearchQuery: ($, { query }) =>
      query.trim() === ""
        ? $.evolve({ query, hits: [], status: "idle" })
        : $.evolve({ query, status: "loading" }).run(runSearch(query, $.model.attempt)),
    CompletedSearchDocs: ($, { query, hits }) => (query === $.model.query ? $.evolve({ hits, status: "ready" }) : $.model),
    FailedSearchDocs: ($, { query }) => (query === $.model.query ? $.evolve({ hits: [], status: "error" }) : $.model),
    ClickedRetrySearch: ($) =>
      $.evolve({ attempt: (attempt) => attempt + 1, status: "loading" }).run(runSearch($.model.query, $.model.attempt + 1)),
    PickedSearchResult: ($, { id }) => {
      const hit = $.model.hits.find((candidate) => candidate.id === id);
      return hit ? $.evolve({ search: false }).run(OpenSearchResult.make({ url: hit.url })) : $.model;
    },
    ChangedReadingTheme: ($, { theme }) => $.evolve({ theme, themePicked: true }).run(ApplyReadingTheme.make({ theme })),
    ChangedActiveHeading: ($, { id }) => (id === $.model.active ? $.model : $.evolve({ active: id })),
  },
  view: (h, model) =>
    h.div
      .class("contents")
      .children(
        h.header
          .class("reader-bar")
          .children(
            Trigger(
              h,
              model,
              MENU_BUTTON,
              "navigation",
              Button(h, { variant: "ghost", buttonSize: "icon", className: "reader-icon-button", ariaLabel: "Open navigation", children: [MenuIcon(h)] }),
            ),
            Brand(h),
            SearchIconButton(h, model),
          ),
        h.aside
          .class("reader-sidebar")
          .attr("data-reader-scroll", "")
          .children(Brand(h), SearchPill(h, model), Navigation(h, model, "sidebar"), SidebarFoot(h, model)),
        Drawer(h, model),
        Search(h, model),
      ),
  subscriptions: () => [
    HtmlSubscription.onCustomEvent(READER_REQUEST_EVENT, ({ detail }) => {
      // Heard live: the request needs no replay on a later read.
      takeReaderRequest();
      return Schema.is(Request)(detail) ? DocsReaderMessage.RequestedReader({ request: detail }) : undefined;
    }),
  ],
});

export { DocsReaderMessage };
