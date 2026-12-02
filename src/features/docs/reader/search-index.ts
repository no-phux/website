/**
 * The browser's handle on the static search index (dist/api/search.json):
 * Fumadocs' static client, loaded on first use. No Effect code, so the docs
 * layout's first-paint keys (src/features/docs/reader/reader-keys.ts) can warm the
 * index the moment a visitor reaches for search, before the reader starts.
 */
export type RawHit = {
  id: string;
  url: string;
  type: "page" | "heading" | "text";
  content: unknown;
  breadcrumbs?: ReadonlyArray<unknown>;
};
type Client = { search(query: string): Promise<ReadonlyArray<RawHit>> };
const clients = new Map<number, Promise<Client>>();

export function searchClient(attempt: number): Promise<Client> {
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

let warmed = false;

/**
 * Starts loading the index (the client loads it on its first search), so the
 * first keystroke finds it ready. Errors stay quiet here: the real search
 * reports them, and Try again uses a fresh cache key.
 */
export function prewarmSearch(): void {
  if (warmed) return;
  warmed = true;
  void searchClient(0)
    .then((client) => client.search(""))
    .catch(() => {});
}
