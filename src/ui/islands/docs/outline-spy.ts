/**
 * The reader outline's scroll spy, as an engine on the outline list
 * (src/ui/engine.ts): Fumadocs' single-anchor heading observer, as the reader
 * had it, and the sidebar scroll that keeps the active link in view.
 */
import { Schema } from "effect";
import { engineMount } from "../../engine.ts";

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
  if (box.top < view.top + 24 || box.bottom > view.bottom - 24) link.scrollIntoView({ block: "nearest" });
}
