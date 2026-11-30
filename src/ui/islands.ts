/**
 * When src/ui/client.ts starts an island. The server writes it on the
 * container as `data-fluid-load` (src/ui/render.ts); until an island starts,
 * its server HTML (or a client-only island's fallback) is the page, and the
 * Effect runtime has not loaded for it.
 *
 * - `eager`: at once. For an island that is the page's content.
 * - `idle`: once the browser is idle.
 * - `visible`: when the island comes within 200px of the viewport.
 * - `interaction`: on the first pointer, touch or keyboard focus that reaches it.
 * - `manual`: never on its own; code calls `startIsland` (Consent does).
 */
export const ISLAND_LOADS = ["eager", "idle", "visible", "interaction", "manual"] as const;
export type IslandLoad = (typeof ISLAND_LOADS)[number];

/** How an island takes over its container: adopt the server's nodes, or mount over a fallback. */
export type IslandMode = "hydrate" | "client";

/** Stops a running island: its Scope closes and every mount's release runs. */
export type StopIsland = () => void;

/**
 * The default export of an island entry, `src/ui/islands/<Name>.island.ts`.
 * `src/ui/island.ts`'s `defineIsland` builds one; client.ts finds every entry
 * by file name, so adding an island edits no shared file.
 */
export type IslandStart = (container: Element, state: unknown, mode: IslandMode) => StopIsland;
