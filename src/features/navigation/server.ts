import { HtmlServer } from "@effect/ui/html";
import { islandOptions, renderIsland } from "../../ui/render.ts";
import { SiteNav, type SiteNavProps } from "./site-nav.ts";

export const renderSiteNav = (props: SiteNavProps) =>
  renderIsland("SiteNav", HtmlServer.renderToHtml(SiteNav, props, islandOptions("SiteNav")), { load: "interaction" });
