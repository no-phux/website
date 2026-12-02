/**
 * Small stroke icons for the documentation reader. Decorative: the control
 * around each carries the accessible name.
 */
import type { Html } from "@effect/ui/html";

type Shape = { readonly tag: "path"; readonly d: string } | { readonly tag: "rect"; readonly x: string; readonly y: string; readonly width: string; readonly height: string; readonly rx: string } | { readonly tag: "circle"; readonly cx: string; readonly cy: string; readonly r: string };

function icon<M>(h: Html.H<M>, shapes: ReadonlyArray<Shape>) {
  return h.svg
    .attrs({
      width: "16",
      height: "16",
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.3",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(
      shapes.map((shape) => {
        switch (shape.tag) {
          case "path":
            return h.path.attr("d", shape.d);
          case "rect":
            return h.rect.attrs({ x: shape.x, y: shape.y, width: shape.width, height: shape.height, rx: shape.rx });
          case "circle":
            return h.circle.attrs({ cx: shape.cx, cy: shape.cy, r: shape.r });
        }
      }),
    );
}

const COPY: ReadonlyArray<Shape> = [
  { tag: "rect", x: "5.5", y: "5.5", width: "8", height: "8", rx: "1.6" },
  { tag: "path", d: "M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8a1.3 1.3 0 0 0-1.3 1.3v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7" },
];
const CHECK: ReadonlyArray<Shape> = [{ tag: "path", d: "m3.5 8.5 3 3 6-7" }];

export const CopyIcon = <M>(h: Html.H<M>) => icon(h, COPY);
export const CheckIcon = <M>(h: Html.H<M>) => icon(h, CHECK);
export const MarkdownIcon = <M>(h: Html.H<M>) =>
  icon(h, [
    { tag: "rect", x: "1.5", y: "3.5", width: "13", height: "9", rx: "1.6" },
    { tag: "path", d: "M4 10.5v-5l2 2.2 2-2.2v5M11.5 5.5v5m0 0-1.6-1.7m1.6 1.7 1.6-1.7" },
  ]);
export const SourceIcon = <M>(h: Html.H<M>) => icon(h, [{ tag: "path", d: "m5.5 4.5-3.5 3.5 3.5 3.5M10.5 4.5l3.5 3.5-3.5 3.5" }]);
export const SearchIcon = <M>(h: Html.H<M>) =>
  icon(h, [
    { tag: "circle", cx: "7", cy: "7", r: "4.5" },
    { tag: "path", d: "m10.5 10.5 3 3" },
  ]);
export const MenuIcon = <M>(h: Html.H<M>) => icon(h, [{ tag: "path", d: "M2.5 5h11M2.5 11h11" }]);
export const CloseIcon = <M>(h: Html.H<M>) => icon(h, [{ tag: "path", d: "m4 4 8 8M12 4l-8 8" }]);
export const HashIcon = <M>(h: Html.H<M>) => icon(h, [{ tag: "path", d: "M6 2.5 5 13.5M11 2.5l-1 11M2.5 5.5h11M2 10.5h11" }]);

/** The same glyphs as markup, for the code copy control the engine adds to static code. */
export const COPY_SVG =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8a1.3 1.3 0 0 0-1.3 1.3v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7"/></svg>';
export const CHECK_SVG =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m3.5 8.5 3 3 6-7"/></svg>';
