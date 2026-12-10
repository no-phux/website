/**
 * The landing's install actions as Fluid buttons (Effect UI, server-rendered).
 * The static label is the no-JavaScript fallback; src/features/install/platform.ts
 * rewrites `[data-device-label]`, `[data-device-icon]` and the href for the
 * visitor's OS.
 */
import type { Html } from "@effect/ui/html";
import { docsHref } from "../../lib/site.ts";
import { LinkButton } from "../../vendor/effect-ui/fluid/button.ts";
import { renderStatic } from "../../ui/render.ts";

type Action = { readonly label: string; readonly href: string; readonly icon: string };

function deviceButton(h: Html.H<never>, action: Action, className: string) {
  return LinkButton(h, {
    href: action.href,
    children: [h.span.attr("data-device-label", "").children(action.label)],
    trailingIcon: h.span.attrs({ "data-device-icon": "", "aria-hidden": "true" }).children(action.icon),
    className,
  }).attr("data-device-install", "");
}

/** The hero: the device download, then the quickstart guide. */
export function heroActions(action: Action): Promise<string> {
  return renderStatic("HomeHeroActions", (h) =>
    h.div.class("contents").children(
      deviceButton(h, action, "download-primary"),
      LinkButton(h, {
        href: docsHref("/getting-started"),
        variant: "ghost",
        children: ["Quickstart"],
        trailingIcon: h.span.attr("aria-hidden", "true").children("→"),
        className: "try-link",
      }),
    ),
  );
}

/** One device download button (the closing action). */
export function deviceInstall(action: Action, className: string): Promise<string> {
  return renderStatic("HomeDeviceInstall", (h) => deviceButton(h, action, className));
}
