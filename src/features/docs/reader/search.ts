/**
 * Documentation search over the static index (dist/api/search.json, built by
 * scripts/build-search.mjs): the result shape the reader shows, the page-group
 * ranking, and the highlight segments of a result's text. The browser half
 * (`searchDocs`) loads Fumadocs' static client lazily (search-index.ts), so
 * the reader's server render never touches it.
 */
import { Schema } from "effect";
import { searchClient } from "./search-index.ts";

export const SearchHit = Schema.Struct({
  id: Schema.String,
  url: Schema.String,
  type: Schema.Literals(["page", "heading", "text"]),
  /** Markdown with `<mark>` around the matched words. */
  content: Schema.String,
  breadcrumbs: Schema.Array(Schema.String),
});
export type SearchHit = typeof SearchHit.Type;

function normalizedTitle(value: string) {
  return value.replace(/<\/?mark>/g, "").toLocaleLowerCase().trim();
}

/** A title or query without spaces or hyphens: "Key bindings" and "keybindings" meet. */
const compact = (value: string) => value.replace(/[\s-]+/g, "");
/** A simple plural or singular: "hook" and "Hooks" meet. */
const singular = (value: string) => (value.length > 3 && value.endsWith("s") ? value.slice(0, -1) : value);

/**
 * Exact title (ignoring spaces, hyphens and a plural s), then title prefix
 * ("config" → Configuration), then a word in the title.
 */
function titleMatch(title: string, query: string) {
  if (!query) return 0;
  if (title === query || singular(compact(title)) === singular(compact(query))) return 3;
  if (title.startsWith(query) || compact(title).startsWith(compact(query))) return 2;
  if (title.split(/[\s/-]+/).some((word) => word.startsWith(query))) return 1;
  return 0;
}

/** Sections shown under each page, so the next page is never far down the list. */
export const SECTIONS_PER_PAGE = 3;

/**
 * Rank page groups, never individual hits: headings stay with their page.
 * Title matches lead, the shorter title first on a tie; the rest keep the
 * index's order. Each page keeps at most SECTIONS_PER_PAGE section hits.
 */
export function rankPages<T extends { readonly type: string; readonly content: string }>(results: ReadonlyArray<T>, query: string): T[] {
  const needle = normalizedTitle(query);
  const groups: { score: number; length: number; items: T[] }[] = [];
  for (const result of results) {
    if (result.type === "page" || groups.length === 0) {
      const title = normalizedTitle(result.content);
      groups.push({ score: result.type === "page" ? titleMatch(title, needle) : 0, length: title.length, items: [] });
    }
    groups[groups.length - 1]!.items.push(result);
  }
  return groups
    .sort((a, b) => b.score - a.score || (a.score > 0 ? a.length - b.length : 0))
    .flatMap((group) => {
      const [first, ...rest] = group.items;
      return first!.type === "page" ? [first!, ...rest.slice(0, SECTIONS_PER_PAGE)] : group.items.slice(0, SECTIONS_PER_PAGE);
    });
}

export type Segment = { readonly text: string; readonly mark: boolean; readonly code: boolean; readonly strong: boolean };

/** Inline HTML the index can carry; anything else in angle brackets is text (`<event>`, `<id>`). */
const INLINE_TAG = /<\/?(?:a|abbr|b|br|cite|del|em|i|ins|s|small|span|strong|sub|sup|u)(?:\s[^>]*)?\/?>/gi;
const STRONG_ON = "\uE000";
const STRONG_OFF = "\uE001";

/**
 * A result's Markdown as plain segments: `<mark>` runs are highlighted,
 * backtick runs are code, `**bold**` runs are strong, links keep their text,
 * and only real inline HTML tags go, so placeholders like `<event>` stay.
 */
export function segments(content: string): ReadonlyArray<Segment> {
  const out: Segment[] = [];
  const plain = content
    .replace(/<(kbd|code)>(.*?)<\/\1>/g, "`$2`")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, `${STRONG_ON}$2${STRONG_OFF}`)
    .replace(INLINE_TAG, "");
  let mark = false;
  let strong = false;
  for (const part of plain.split(/(<\/?mark>|\uE000|\uE001)/)) {
    if (part === "<mark>") mark = true;
    else if (part === "</mark>") mark = false;
    else if (part === STRONG_ON) strong = true;
    else if (part === STRONG_OFF) strong = false;
    else if (part) {
      part.split(/(`[^`]*`)/).forEach((piece) => {
        if (!piece) return;
        const code = piece.length > 1 && piece.startsWith("`") && piece.endsWith("`");
        out.push({ text: code ? piece.slice(1, -1) : piece, mark, code, strong });
      });
    }
  }
  return out;
}

/** Plain text of a result, for its accessible label. */
export const plainText = (content: string) => segments(content).map((segment) => segment.text).join("");

/** Searches the static index in the browser; rejects when the index cannot load. */
export async function searchDocs(query: string, attempt: number): Promise<ReadonlyArray<SearchHit>> {
  const results = await (await searchClient(attempt)).search(query);
  const hits = results.map((result) => ({
    id: result.id,
    url: result.url,
    type: result.type,
    content: String(result.content ?? ""),
    breadcrumbs: (result.breadcrumbs ?? []).map((crumb) => String(crumb)),
  }));
  return rankPages(hits, query);
}
