/**
 * The reader's search keys and buttons, live from first paint. `/` (unless
 * the reader is typing somewhere) and ⌘K or Ctrl-K open search; the search
 * and menu buttons of the reader's chrome open search and the navigation
 * drawer. Each asks the reader island (src/ui/islands/docs/reader.ts), and
 * starts it at once if the browser has not been idle yet. Reaching for search
 * (hover, focus, or opening it) starts loading the search index. This module
 * holds no Effect code: the reader and the runtime load only when they start.
 */
import { startIsland } from "../../ui/island-loader.ts";
import { requestReader, type ReaderRequest } from "../../ui/islands/docs/reader-events.ts";
import { prewarmSearch } from "../../ui/islands/docs/search-index.ts";

function ask(open: ReaderRequest["open"], trigger: Element | null = null) {
  // The index is megabytes: start it with the dialog, not the first keystroke.
  if (open === "search") prewarmSearch();
  requestReader({ open, trigger: trigger?.id || null });
  const reader = document.querySelector<HTMLElement>('[data-fluid-island="DocsReader"]');
  if (reader) void startIsland(reader);
}

function isTyping(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName);
}

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey) return;
  // Shift is allowed for `/`: German, Spanish, Nordic and similar layouts type it as Shift+7.
  const modK = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "k";
  const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !isTyping(event.target);
  if (!modK && !slash) return;
  event.preventDefault();
  ask("search");
});

document.addEventListener("click", (event) => {
  const target = event.target as Element | null;
  const search = target?.closest?.("[data-docs-search]") ?? null;
  const menu = target?.closest?.("[data-docs-menu]") ?? null;
  if (search) ask("search", search);
  else if (menu) ask("navigation", menu);
});

// A pointer resting on, or focus reaching, a search button is intent enough.
for (const type of ["pointerover", "focusin"] as const) {
  document.addEventListener(type, (event) => {
    if ((event.target as Element | null)?.closest?.("[data-docs-search]")) prewarmSearch();
  });
}

function markReady() {
  for (const reader of document.querySelectorAll<HTMLElement>(".reader")) reader.dataset.searchReady = "true";
}
markReady();
document.addEventListener("astro:page-load", markReady);
