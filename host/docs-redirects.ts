/**
 * Retired docs URLs. Astro still emits these as HTML meta-refresh pages
 * (`docsRedirects` in astro.config.mjs). The docs host worker 301s every
 * HTML form to the canonical page. `<path>.md` stays an asset so the
 * markdown helper can 301 to the canonical `.md` twin; a cached 301 must
 * not stop on the stub.
 *
 * `/migrate` and `/tmux-import` HTML add `#coming-from-another-multiplexer`
 * in the worker. The target here stays `/config` so `.md` goes to
 * `/config.md`.
 *
 * `/concepts/when-to-use` is not in this map. Its markdown response is a
 * 302 chosen per request (`docAliasCandidates`).
 */
export const DOC_REDIRECTS = {
  "/quickstart": "/getting-started",
  "/build-on": "/building",
  "/quickstart/install": "/installation",
  "/quickstart/config": "/config",
  "/concepts/coming-from": "/getting-started",
  "/concepts/vision": "/architecture",
  "/remote-access": "/remote",
  "/consumers": "/clients",
  "/wire": "/protocol",
  "/consumers/agents/cli": "/scripting",
  "/consumers/agents/targeting": "/scripting",
  "/consumers/agents/json": "/scripting",
  "/consumers/agents/integrations": "/scripting",
  "/consumers/agents": "/scripting",
  "/consumers/attention": "/agent-waiting",
  "/consumers/harness": "/agents",
  "/consumers/mission": "/agents",
  "/consumers/mcp": "/terminal-mcp",
  "/consumers/claude": "/claude-code",
  "/consumers/grok": "/grok",
  "/consumers/omp": "/omp",
  "/consumers/opencode-v2": "/opencode",
  "/consumers/pi": "/pi",
  "/consumers/pi-in-60-seconds": "/pi",
  "/consumers/getting-started": "/agents",
  "/consumers/android": "/clients",
  "/consumers/ios": "/clients",
  "/consumers/cockpit": "/clients",
  "/consumers/desktop": "/clients",
  "/consumers/web": "/clients",
  "/consumers/tui": "/getting-started",
  "/consumers/tui/commands": "/getting-started",
  "/consumers/tui/configuration": "/getting-started",
  "/consumers/tui/interface": "/getting-started",
  "/consumers/tui/automation": "/getting-started",
  "/consumers/tui/reference": "/getting-started",
  "/consumers/recording": "/getting-started",
  "/consumers/build-a-client": "/protocol",
  "/consumers/sdk": "/protocol",
  "/wire/changelog": "/protocol",
  "/wire/l1": "/protocol",
  "/wire/l2": "/protocol",
  "/wire/l3": "/protocol",
  "/wire/tutorial": "/protocol",
  "/wire/appendix-encoding": "/protocol",
  "/wire/appendix-reserved": "/protocol",
  "/wire/coordinator": "/protocol",
  "/wire/input": "/protocol",
  "/wire/proto": "/protocol",
  "/wire/workload-auth": "/protocol",
  "/architecture/diagram": "/architecture",
  "/architecture/client-runtime": "/architecture",
  "/architecture/crate-graph": "/architecture",
  "/architecture/data-model": "/architecture",
  "/architecture/declared-producers": "/architecture",
  "/architecture/defguard-federation": "/architecture",
  "/architecture/desktop-verification": "/architecture",
  "/architecture/desktop": "/architecture",
  "/architecture/module-structure": "/architecture",
  "/architecture/phux-and-herdr": "/architecture",
  "/architecture/predictive-echo": "/architecture",
  "/architecture/process-model": "/architecture",
  "/architecture/render-layering": "/architecture",
  "/architecture/state-sync": "/architecture",
  "/architecture/threading": "/architecture",
  "/architecture/transport": "/architecture",
  "/architecture/usage-collector": "/architecture",
  "/architecture/verification": "/architecture",
  "/architecture/operations": "/troubleshooting",
  // Guides merged into their parent page in the 2026-11 docs consolidation.
  "/roadmap": "/docs",
  "/migrate": "/config",
  "/tmux-import": "/config",
  "/plugin-actions": "/plugins",
  "/omarchy": "/distros",
  "/agent-shims": "/agent-reference",
  "/agent-skill": "/agent-reference",
  "/chief-of-staff": "/acp",
  "/public-api": "/scripting",
  "/hub-mail": "/remote-reference",
  "/forwarding": "/ssh",
  "/native-terminal": "/client-options",
  "/audit": "/security",
  "/approvals": "/security",
  "/onepassword": "/security",
  "/enterprise": "/security",
  "/build-a-client": "/building",
  "/any-program-status": "/program-protocol",
  "/protocol-changes": "/protocol",
  "/host-services": "/protocol-files",
  "/mirrors": "/resource-kinds",
  "/applications": "/resource-kinds",
  "/architecture-target": "/architecture",
  "/brand-assets": "/design-language",
  "/ci-plan": "/ci",
  "/mutation-testing": "/development",
} as const;

export type DocRedirectPath = keyof typeof DOC_REDIRECTS;

const HTML_ALIAS_SECTION: Partial<Record<DocRedirectPath, string>> = {
  "/migrate": "coming-from-another-multiplexer",
  "/tmux-import": "coming-from-another-multiplexer",
};

// Enumerate the supported HTML forms once. Markdown uses docAliasCandidates
// so it can find the right twin rather than redirecting to an HTML stub.
const htmlAliases = new Map<string, string>();
for (const alias of Object.keys(DOC_REDIRECTS) as DocRedirectPath[]) {
  const section = HTML_ALIAS_SECTION[alias];
  const target = section ? `${DOC_REDIRECTS[alias]}#${section}` : DOC_REDIRECTS[alias];
  for (const path of [alias, `${alias}/`, `${alias}.html`, `${alias}/index.html`]) {
    htmlAliases.set(path, target);
  }
}

export function htmlAliasTarget(pathname: string): string | undefined {
  return htmlAliases.get(pathname);
}

/**
 * Pages to try for a markdown alias, in order.
 * `/concepts/when-to-use` is probed here on each request. `docsRedirects`
 * picks that same choice once, when the HTML stub is built. The markdown
 * response is therefore a 302: a cached 301 to `/concepts.md` would outlive
 * the compare page shipping.
 */
export function docAliasCandidates(pathname: string): readonly string[] {
  if (pathname === "/concepts/when-to-use") return ["/compare", "/concepts"];
  const target = DOC_REDIRECTS[pathname as DocRedirectPath];
  return target ? [target] : [];
}

/** The redirect map Astro builds. Compare is included only when that page exists. */
export function docsRedirects(comparePublished: boolean): Record<string, string> {
  return {
    ...DOC_REDIRECTS,
    "/concepts/when-to-use": comparePublished ? "/compare" : "/concepts",
  };
}
