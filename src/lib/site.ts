// Public identity lives here. Commands, package names and protocol identifiers
// are separate contracts; changing the display name does not rename them.
const name = "phux";
// Technical identity shared with the product README and documentation.
const oneLiner = "A terminal multiplexer whose server you can drive from code.";

export const SITE = {
  name,
  domain: "phux.sh",
  url: "https://phux.sh",
  docsDomain: "docs.phux.sh",
  docsUrl: "https://docs.phux.sh",
  category: "Terminal multiplexer",
  tagline: oneLiner,
  description: oneLiner,
  github: "https://github.com/no-phux/phux",
  // One switch for the visual system. Mode tokens live in global.css.
  designMode: "terminal",
  // Names the /og.png artwork. Link previews cache by URL, so change this
  // whenever src/pages/og.png.ts draws a different picture.
  previewArtwork: "terminal-dither-plate",
  // Set when the WS demo backend is deployed. When empty the terminal island
  // renders the static poster + a "coming online" state instead of dialing out.
  demoWsUrl: import.meta.env.PUBLIC_PHUX_DEMO_WS ?? "",
} as const;

/**
 * Landing copy and document metadata.
 */
export const HOME = {
  headline: "Close the window. Keep the session.",
  lede: "The phux server keeps your shells and agents running on your machine. Pick up in the browser, on desktop, on your phone or in the terminal.",
  title: `${name} — terminal multiplexer`,
  description: "An open-source terminal multiplexer. Reattach to running shells across your own machines over SSH or Tailscale. No phux account.",
} as const;

/** Content-page <title>: the topic leads (it is what people search); the brand trails once. */
export function pageTitle(topic: string): string {
  return new RegExp(`\\b${SITE.name}\\b`, "i").test(topic) ? topic : `${topic} — ${SITE.name}`;
}

// Shared by the docs home and its searchable Markdown representation.
export const OVERVIEW = {
  title: "Your agents, still running",
  nav: "Home",
  summary:
    "phux keeps your terminals, and the coding agents in them, going after you close the window. It shows which one needs you, and you can pick it up at your desk, on your phone or over SSH.",
  picture: {
    src: "/product/agents/claude-code.webp",
    width: 1800,
    height: 1080,
    alt: "The phux desktop app. The sidebar lists two Claude Code sessions: api, which is working, and web, marked needs you.",
    caption: "Two Claudes. One is busy, one needs an answer, and you can tell from here.",
  },
  agents: [
    { href: "/claude-code", name: "Claude Code" },
    { href: "/codex", name: "Codex" },
    { href: "/opencode", name: "OpenCode" },
    { href: "/pi", name: "Pi" },
    { href: "/omp", name: "Oh My Pi" },
    { href: "/grok", name: "Grok" },
  ],
  install: "curl -fsSL https://phux.sh/install | sh",
  firstRun: [
    { label: "Start", action: "phux new work", detail: "A shell, in a session called work." },
    { label: "Leave", action: "Ctrl-A, then d", detail: "Or just close the window." },
    { label: "Come back", action: "phux attach work", detail: "Same shell, same output." },
  ],
  continuity: "Leaving never stops anything. A reboot does.",
  paths: [
    { href: "/agent-waiting", title: "Who’s waiting for you", text: "One key takes you to the agent that stopped to ask." },
    { href: "/agent-quickstart", title: "Agents working together", text: "Two agents, one hand-off, start to finish." },
    { href: "/remote", title: "From another machine", text: "Your desktop’s sessions, on your laptop." },
  ],
} as const;

// The visible handoff and the overview's Markdown/search representation agree.
export const AGENT_START = {
  prompt: "Read https://docs.phux.sh/llms.txt and help me get started with phux. Choose the setup for my agent host, check my installed version, and verify a read before sending input. Use exact pane targets and bounded waits. Ask before interrupting or destroying existing work.",
  // GET /search.json (host/search.ts); llms.txt documents the same contract.
  search: {
    example: `${SITE.docsUrl}/search.json?q=detach+session`,
    text: "Search the docs as JSON: the ten best-matching sections, each with its url, markdown, page, heading, and text. Without q, every section.",
  },
} as const;

/**
 * Absolute docs origin in production builds so marketing chrome lands on
 * docs.phux.sh instead of bouncing through a same-host 301. `astro dev`
 * stays same-origin so the local tree is clickable.
 *
 * Override with PUBLIC_DOCS_ORIGIN when previewing a split locally.
 */
export const DOCS_ORIGIN =
  import.meta.env.PUBLIC_DOCS_ORIGIN ?? (import.meta.env.PROD ? SITE.docsUrl : "");

export function docsHref(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return DOCS_ORIGIN ? `${DOCS_ORIGIN}${normalized}` : normalized;
}

export const MARKETING_NAV = [
  { href: docsHref("/overview"), label: "Docs" },
  { href: "/demos", label: "Demos" },
  { href: docsHref("/clients"), label: "Clients" },
  { href: docsHref("/agents"), label: "Agents" },
  { href: SITE.github, label: "GitHub", external: true },
] as const;

export const NAV = MARKETING_NAV;
