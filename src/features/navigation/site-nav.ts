/**
 * The marketing top bar's links, with Fluid's hover: one highlight glides to
 * the link under the pointer or focus. The links are real anchors, so the bar
 * works before hydration and without JavaScript; only the glide needs the
 * client.
 */
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { ObserveFluidHover, fluidHoverClasses } from "../../vendor/effect-ui/fluid/fluid-hover-motion.ts";
import { cn } from "../../vendor/effect-ui/fluid/lib/utils.ts";
import { githubIcon } from "../../ui/icons.ts";

const NavLink = Schema.Struct({
  href: Schema.String,
  label: Schema.String,
  current: Schema.Boolean,
  external: Schema.Boolean,
  ariaLabel: Schema.optionalKey(Schema.String),
  /** The GitHub link carries the mark and a quiet "Source" tail. */
  github: Schema.optionalKey(Schema.Boolean),
});
export type NavLink = typeof NavLink.Type;

export const SiteNavProps = Schema.Struct({ links: Schema.Array(NavLink) });
export type SiteNavProps = typeof SiteNavProps.Type;

export const SiteNav = Html.component({
  name: "SiteNav",
  props: SiteNavProps,
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.div
      .attr("data-fluid-hover-root", "")
      .class("site-nav-links relative isolate flex items-center gap-1 max-[379px]:gap-0.5")
      .children(
        h.div
          .attrs({ "data-slot": "fluid-hover-highlight", "aria-hidden": "true" })
          .onMount(ObserveFluidHover({ reducedMotion: "user" }))
          .class(cn(fluidHoverClasses, "rounded-lg")),
        h.props.links.map((link, index) =>
          h.a
            .key(link.href)
            .attrs({
              href: link.href,
              "aria-current": link.current ? "page" : undefined,
              "aria-label": link.ariaLabel,
              target: link.external ? "_blank" : undefined,
              rel: link.external ? "noopener noreferrer" : undefined,
              "data-fluid-hover-index": String(index),
            })
            .class(
              cn(
                // Tighter below 380px, so all five links fit a 320px phone unscrolled.
                "relative z-10 inline-flex h-9 items-center gap-1.5 rounded-lg px-3 max-[379px]:px-1.5 whitespace-nowrap",
                "text-[length:var(--fs-body)] leading-[var(--lh-body)] text-muted-foreground transition-colors duration-80",
                "hover:text-foreground aria-[current=page]:text-foreground motion-reduce:transition-none",
              ),
            )
            .children(
              link.github && githubIcon(h),
              // Below 380px the mark alone stands for GitHub (the link keeps its
              // aria-label), so the bar fits beside the wordmark without clipping.
              link.github ? h.span.class("max-[379px]:hidden").children(link.label) : h.span.children(link.label),
            ),
        ),
      ),
});
