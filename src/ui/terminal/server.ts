/**
 * Server renders of the terminal's islands, for Astro frontmatter (kept apart
 * from the island modules so the browser bundles never take in the server
 * renderer). Stub Layers satisfy each render's Commands: none runs on the
 * server.
 */
import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { docsHref } from "../../lib/site.ts";
import { HeroDemo, heroDemoServerLayer } from "../islands/hero-demo.ts";
import { PhonePair } from "../islands/phone-pair.ts";
import { islandOptions, renderClientOnly, renderIsland } from "../render.ts";
import { StandaloneTerminal } from "../islands/standalone-terminal.ts";
import { phuxTerminalProps, type PhuxTerminalProps } from "./phux-terminal.ts";

/**
 * The landing's tour and live demo. The tour is drawn on the server (its
 * settled first chapter, the no-JavaScript and reduced-motion view); the
 * island starts when the section nears the viewport.
 */
export async function renderHeroDemo(wsUrl: string): Promise<string> {
  const island = await renderIsland(
    "HeroDemo",
    HtmlServer.renderToHtml(HeroDemo, { wsUrl }, islandOptions("HeroDemo")).pipe(Effect.provide(heroDemoServerLayer)),
    { load: "visible" },
  );
  // Effect UI writes only text inside <noscript>, so its links live here.
  return `<div class="hero-demo">${island}<noscript><p><a href="/embed">Open the hosted shell</a> or <a href="${docsHref("/getting-started")}">start locally</a>.</p></noscript></div>`;
}

/**
 * The standalone hosted terminal: its chrome renders on the server and it
 * starts at once. Its Commands are provided with it and only run on a
 * visitor's request or from its browser-only mounts, never on the server.
 */
export function renderTerminal(props: Partial<PhuxTerminalProps>): Promise<string> {
  return renderIsland(
    "StandaloneTerminal",
    HtmlServer.renderToHtml(StandaloneTerminal, phuxTerminalProps(props), islandOptions("StandaloneTerminal")),
  );
}

/**
 * The phone half of a pairing link: it reads the code from the fragment, so
 * it draws in the browser. The server sends the island's first state (the
 * reading note, in its reserved box) so nothing below moves when it starts.
 */
export function renderPhonePair(wsUrl: string): string {
  return renderClientOnly("PhonePair", PhonePair, { wsUrl }, {
    // Without JavaScript there is no shell to attach: the reading note never
    // resolves, so its reserved box gives way to one that says so.
    fallback:
      '<div class="phone-pair"><p class="phone-note phone-reading" role="status">Reading your pairing link…</p></div>' +
      '<noscript><style>.phone-pair{display:none}</style><p class="phone-note">This shell needs JavaScript. <a href="https://docs.phux.sh/installation">Install phux locally instead.</a></p></noscript>',
  });
}
