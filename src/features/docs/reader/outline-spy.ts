/**
 * The reader outline's scroll spy, as an engine on the outline list
 * (src/ui/engine.ts): Fumadocs' single-anchor heading observer, as the reader
 * had it, and the sidebar scroll that keeps the active link in view. Also the
 * navigation's own reveal, which brings the current page's link into view in
 * the sidebar and the drawer whether or not the page has an outline.
 */
import { Schema } from "effect";
import { engineMount } from "../../../ui/engine.ts";

/**
 * The outline's scroll spy: watches the page's headings and reports the one
 * in view (the nearest to the top when none is), and keeps its link visible
 * in the scrolling sidebar without dragging it on every scroll.
 */
export type HeadingSpy = { readonly stop: () => void; readonly reveal: (id: string | null) => void };
export const TrackActiveHeading = engineMount(
  "TrackActiveHeading",
  { args: { anchors: Schema.Array(Schema.String), active: Schema.NullOr(Schema.String) } },
  {
    acquire: (list: HTMLUListElement, { anchors, active }, emit: (id: string | null) => void): HeadingSpy => {
      const spy = watchHeadings(anchors, emit);
      const reveal = (id: string | null) => revealOutlineLink(list, id);
      reveal(active);
      return { stop: spy, reveal };
    },
    update: (spy, { active }) => spy.reveal(active),
    release: (spy) => spy.stop(),
  },
);

/**
 * Keeps the current page's navigation link in view: when the sidebar loads or
 * the drawer opens with the link outside its scrolling box, the box scrolls
 * to centre it. Only the box scrolls, never the page.
 */
export const RevealActivePage = engineMount(
  "RevealActivePage",
  { args: { pathname: Schema.String } },
  {
    acquire: (nav: HTMLElement) => {
      let frame = requestAnimationFrame(() => revealActivePage(nav));
      return {
        reveal: () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => revealActivePage(nav));
        },
        stop: () => cancelAnimationFrame(frame),
      };
    },
    update: (handle) => handle.reveal(),
    release: (handle) => handle.stop(),
  },
);

/**
 * Centres `a.reader-nav-link[aria-current=page]` in the part of its
 * `[data-reader-scroll]` box below the box's sticky `[data-reader-scroll-head]`
 * (brand and search, or the drawer's Close), when it is out of that view.
 */
export function revealActivePage(nav: HTMLElement) {
  const link = nav.querySelector<HTMLElement>('a.reader-nav-link[aria-current="page"]');
  const scroller = link?.closest<HTMLElement>("[data-reader-scroll]");
  if (!link || !scroller) return;
  const box = link.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  // Hidden (the sidebar on a phone): nothing to reveal.
  if (view.height === 0 || box.height === 0) return;
  const top = viewTop(scroller, view);
  const height = view.bottom - top;
  if (box.top >= top && box.bottom <= view.bottom) return;
  scroller.scrollTop += box.top - top - (height - box.height) / 2;
}

/** Fumadocs' single-anchor observer, as the reader had it: the first heading in view wins. */
function watchHeadings(anchors: ReadonlyArray<string>, emit: (id: string | null) => void): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  const state = new Map(anchors.map((id) => [id, { active: false, fallback: false }]));
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.length === 0) return;
      let found: string | null = null;
      for (const [id, item] of state) {
        const entry = entries.find((candidate) => candidate.target.id === id);
        let active = entry ? entry.isIntersecting : item.active && !item.fallback;
        if (found !== null) active = false;
        item.active = active;
        item.fallback = false;
        if (active) found = id;
      }
      const viewTop = entries[0]!.rootBounds?.top;
      if (found === null && viewTop !== undefined) {
        let min = Number.MAX_VALUE;
        for (const id of state.keys()) {
          const element = document.getElementById(id);
          if (!element) continue;
          const distance = Math.abs(viewTop - element.getBoundingClientRect().top);
          if (distance < min) {
            min = distance;
            found = id;
          }
        }
        const fallback = found === null ? undefined : state.get(found);
        if (fallback) Object.assign(fallback, { active: true, fallback: true });
      }
      emit(found);
    },
    { threshold: 0.9 },
  );
  for (const id of anchors) {
    const element = document.getElementById(id);
    if (element) observer.observe(element);
  }
  return () => observer.disconnect();
}

function revealOutlineLink(list: HTMLElement, id: string | null) {
  if (id === null) return;
  const link = list.querySelector<HTMLElement>(`a[href="#${CSS.escape(id)}"]`);
  const scroller = link?.closest<HTMLElement>("[data-reader-scroll]");
  if (!link || !scroller) return;
  const box = link.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const top = viewTop(scroller, view) + 24;
  if (box.top < top) scroller.scrollTop -= top - box.top;
  else if (box.bottom > view.bottom - 24) scroller.scrollTop += box.bottom - (view.bottom - 24);
}

/** The top of a scrolling box's visible area: below its sticky head, when it has one. */
function viewTop(scroller: HTMLElement, view: DOMRect): number {
  const head = scroller.querySelector<HTMLElement>(":scope > [data-reader-scroll-head]");
  return head ? Math.max(view.top, head.getBoundingClientRect().bottom) : view.top;
}
