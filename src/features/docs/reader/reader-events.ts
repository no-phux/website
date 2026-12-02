/**
 * Requests to the documentation reader (src/features/docs/reader/reader.ts) from
 * outside it: the search keys (`/`, ⌘K or Ctrl-K) and the reader's own search
 * and menu buttons, which the docs layout's script hears from first paint
 * (src/features/docs/reader/layout.astro). The reader starts when the browser is
 * idle, or at once on the first request; a request made before it listens is
 * kept and read when it starts, as the consent and install requests are.
 */
export const READER_REQUEST_EVENT = "phux:docs-reader";

export type ReaderRequest = {
  readonly open: "search" | "navigation";
  /** The `id` of the button pressed, which focus returns to on close; `null` for a key. */
  readonly trigger: string | null;
};

let pending: ReaderRequest | null = null;

/** Asks the reader to open search or the navigation drawer. */
export function requestReader(request: ReaderRequest) {
  pending = request;
  document.dispatchEvent(new CustomEvent(READER_REQUEST_EVENT, { detail: request }));
}

/** Reads and clears a request made before the reader was listening. */
export function takeReaderRequest(): ReaderRequest | null {
  const request = pending;
  pending = null;
  return request;
}
