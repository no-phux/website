/**
 * The documentation reader's schemas, messages and Commands
 * (src/ui/islands/docs/reader.ts holds the view and update; the island entry
 * provides the browser Commands).
 */
import { Command, UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { NavGroup, TocItem } from "../../docs/nav.ts";
import { SearchHit } from "./search.ts";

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

export const Request = Schema.Struct({ open: Schema.Literals(["search", "navigation"]), trigger: Schema.NullOr(Schema.String) });
export const SearchStatus = Schema.Literals(["idle", "loading", "ready", "error"]);

export const DocsReaderMessage = UiSchema.TaggedEnum({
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
export type DocsReaderMessage = typeof DocsReaderMessage.Type;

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

/** Puts focus back in the search field (after Try again, whose button leaves with the error). */
export class FocusSearchInput extends Command.Service<FocusSearchInput>()("docs/FocusSearchInput", {
  args: {},
}) {}

/** Stores and applies a reading theme (localStorage `theme`, the `.dark`/`.light` class on <html>). */
export class ApplyReadingTheme extends Command.Service<ApplyReadingTheme>()("docs/ApplyReadingTheme", {
  args: { theme: ReadingTheme },
}) {}

/**
 * The command menu's empty line. Blank while nothing is typed, and while the
 * error alert in the header speaks for the failed search.
 */
export function searchEmptyText(query: string, status: typeof SearchStatus.Type, hits: number): string {
  if (query.trim() === "" || status === "error") return "";
  return status === "loading" && hits === 0 ? "Searching…" : "No results found";
}
