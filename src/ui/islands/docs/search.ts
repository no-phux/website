/**
 * Documentation search over the static index (dist/api/search.json, built by
 * scripts/build-search.mjs): the result shape the reader shows, the page-group
 * ranking, and the highlight segments of a result's text. The browser half
 * (`searchDocs`) loads Fumadocs' static client lazily, so the reader's server
 * render never touches it.
 */
import { Schema } from "effect";

export const SearchHit = Schema.Struct({
  id: Schema.String,
  url: Schema.String,
  type: Schema.Literals(["page", "heading", "text"]),
  /** Markdown with `<mark>` around the matched words. */
  content: Schema.String,
  breadcrumbs: Schema.Array(Schema.String),
});
export type SearchHit = typeof SearchHit.Type;

type RawHit = { id: string; url: string; type: "page" | "heading" | "text"; content: unknown; breadcrumbs?: ReadonlyArray<unknown> };

function normalizedTitle(value: string) {
  return value.replace(/<\/?mark>/g, "").toLocaleLowerCase().trim();
}

/** Exact title, then title prefix ("config" → Configuration), then a word in the title. */
function titleMatch(title: string, query: string) {
  if (!query) return 0;
  if (title === query) return 3;
  if (title.startsWith(query)) return 2;
  if (title.split(/[\s/-]+/).some((word) => word.startsWith(query))) return 1;
  return 0;
}

/** Rank page groups, never individual hits: headings stay with their page. */
export function rankPages<T extends { readonly type: string; readonly content: string }>(results: ReadonlyArray<T>, query: string): T[] {
  const needle = normalizedTitle(query);
  const groups: { score: number; items: T[] }[] = [];
  for (const result of results) {
    if (result.type === "page" || groups.length === 0) {
      groups.push({ score: titleMatch(normalizedTitle(result.content), needle), items: [] });
    }
    groups[groups.length - 1]!.items.push(result);
  }
  return groups.sort((a, b) => b.score - a.score).flatMap((group) => group.items);
}

export type Segment = { readonly text: string; readonly mark: boolean; readonly code: boolean };

/**
 * A result's Markdown as plain segments: `<mark>` runs are highlighted,
 * backtick runs are code, links keep their text and emphasis markers go.
 */
export function segments(content: string): ReadonlyArray<Segment> {
  const out: Segment[] = [];
  const plain = content
    .replace(/<(kbd|code)>(.*?)<\/\1>/g, "`$2`")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/<(?!\/?mark>)[^>]+>/g, "");
  let mark = false;
  for (const part of plain.split(/(<\/?mark>)/)) {
    if (part === "<mark>") mark = true;
    else if (part === "</mark>") mark = false;
    else if (part) {
      part.split(/(`[^`]*`)/).forEach((piece) => {
        if (!piece) return;
        const code = piece.length > 1 && piece.startsWith("`") && piece.endsWith("`");
        out.push({ text: code ? piece.slice(1, -1) : piece, mark, code });
      });
    }
  }
  return out;
}

/** Plain text of a result, for its accessible label. */
export const plainText = (content: string) => segments(content).map((segment) => segment.text).join("");

type Client = { search(query: string): Promise<ReadonlyArray<RawHit>> };
const clients = new Map<number, Promise<Client>>();

function client(attempt: number): Promise<Client> {
  let found = clients.get(attempt);
  if (!found) {
    // The static client caches rejected loads as well as successes, so a
    // retry needs a fresh cache key, not just a repeated query.
    const from = attempt === 0 ? "/api/search.json" : `/api/search.json?retry=${attempt}`;
    found = import("fumadocs-core/search/client/orama-static").then(({ staticClient }) => staticClient({ from }) as unknown as Client);
    clients.set(attempt, found);
  }
  return found;
}

/** Searches the static index in the browser; rejects when the index cannot load. */
export async function searchDocs(query: string, attempt: number): Promise<ReadonlyArray<SearchHit>> {
  const results = await (await client(attempt)).search(query);
  const hits = results.map((result) => ({
    id: result.id,
    url: result.url,
    type: result.type,
    content: String(result.content ?? ""),
    breadcrumbs: (result.breadcrumbs ?? []).map((crumb) => String(crumb)),
  }));
  return rankPages(hits, query);
}
