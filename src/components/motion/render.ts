/**
 * The server render of "Follow the work" (src/ui/islands/motion/phux-explainer.ts)
 * for Astro frontmatter. The server draws the first frame, so the story and
 * its docs link work without JavaScript; the island hydrates when the section
 * comes near the viewport. Kept apart from the island so the browser bundle
 * never takes in the server renderer.
 */
import { HtmlServer } from "@effect/ui/html";
import { PhuxExplainer } from "../../ui/islands/motion/phux-explainer.ts";
import { islandOptions, renderIsland } from "../../ui/render.ts";
import "./PhuxExplainer.css";

/** The "Follow the work" section; its no-JavaScript note stays outside the island. */
export async function renderPhuxExplainer(): Promise<string> {
  const island = await renderIsland(
    "PhuxExplainer",
    HtmlServer.renderToHtml(PhuxExplainer, {}, islandOptions("PhuxExplainer")),
    { load: "visible" },
  );
  return `<section class="wrap phux-explainer" id="how-it-works" aria-labelledby="explainer-title">${island}<noscript><p class="motion-note">Enable JavaScript for interactive scenarios, or follow the documentation link above for the full explanation.</p></noscript></section>`;
}
