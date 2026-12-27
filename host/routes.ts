/**
 * Host split for the static site worker.
 *
 * phux.sh is the product surface (landing, installers, live demo, demo library).
 * docs.phux.sh is the documentation surface (Fumadocs tree + /overview).
 *
 * Pure functions so unit tests do not need a Cloudflare runtime.
 */

import { htmlAliasTarget } from "./docs-redirects";
import SYNCED_DOCS from "./synced-docs.json";

export const SITE_HOST = "phux.sh";
export const DOCS_HOST = "docs.phux.sh";
export const SITE_ALIASES = ["phux.computer", "www.phux.computer"] as const;

/**
 * Paths that belong on docs.phux.sh beyond the synced phux pages. Prefix match,
 * including the exact path. A page phux adds needs no entry here: sync-docs
 * writes its route into ./synced-docs.json, which `DOCS_PATHS` includes.
 */
export const DOCS_PREFIXES = [
  "/overview",
  "/brand-assets",
  "/design-language",
  "/docs",
  "/installation",
  "/getting-started",
  "/concepts",
  "/compare",
  "/roadmap",
  "/config",
  "/keys",
  "/tmux-import",
  "/migrate",
  "/themes",
  "/status-bar",
  "/hooks",
  "/plugins",
  "/plugin-actions",
  "/distros",
  "/projects",
  "/omarchy",
  "/scripting",
  "/pane-command",
  "/arrange-panes",
  "/agent-quickstart",
  "/agent-waiting",
  "/terminal-mcp",
  "/agents",
  "/agent-shims",
  "/agent-skill",
  "/acp",
  "/chief-of-staff",
  "/approvals",
  "/onepassword",
  "/remote",
  "/ssh",
  "/forwarding",
  "/native-terminal",
  "/hub-mail",
  "/enterprise",
  "/audit",
  "/security",
  "/tailscale",
  "/clients",
  "/chat",
  "/share",
  "/embedding",
  "/public-api",
  "/building",
  // Alias of /building. The worker 301s retired docs HTML; Astro's redirect is the fallback.
  "/build-on",
  "/build-a-client",
  "/any-program-status",
  "/program-protocol",
  "/program-sequences",
  "/host-services",
  "/troubleshooting",
  "/reference",
  "/architecture",
  "/architecture-end-state",
  "/architecture-materialization",
  "/architecture-qualification",
  "/architecture-qualification-evidence",
  "/architecture-target",
  "/resource-kinds",
  "/mirrors",
  "/authority",
  "/applications",
  "/libghostty",
  "/decisions",
  "/organization",
  "/organization-store",
  "/protocol",
  "/protocol-changes",
  "/protocol-files",
  "/compatibility",
  "/development",
  "/ci",
  "/ci-plan",
  "/mutation-testing",
  "/windows-desktop-development",
  "/releasing",
  "/substrate",
  // Pre-2026-10 docs URLs. Exact retired paths 301 in the worker.
  // A nested path that is not itself retired still uses Astro's HTML redirect.
  // A missing `<path>.md` for one of these aliases 301s to the canonical twin.
  "/quickstart",
  "/consumers",
  "/remote-access",
  "/performance",
  "/wire",
  "/decisions",
  "/api/search",
  "/api/search.json",
  "/api/sections.json",
  "/search.json",
] as const;

/** Every docs-host prefix: this repo's list plus each synced phux page. */
export const DOCS_PATHS: readonly string[] = [...new Set<string>([...DOCS_PREFIXES, ...SYNCED_DOCS])];

export type HostRoute =
  | { kind: "asset" }
  | { kind: "redirect"; location: string; status: 301 };

export function hostnameOf(host: string): string {
  return host.toLowerCase().split(":")[0] ?? host;
}

export function isDocsHost(host: string): boolean {
  const hostname = hostnameOf(host);
  return hostname === DOCS_HOST || hostname.startsWith("docs.");
}

export function isSiteHost(host: string): boolean {
  const hostname = hostnameOf(host);
  return hostname === SITE_HOST || hostname === `www.${SITE_HOST}`;
}

/** Docs requests for /sitemap-index.xml read the docs-host index, not phux.sh's. */
export function sitemapIndexAsset(host: string, pathname: string): string | undefined {
  if (isDocsHost(host) && pathname === "/sitemap-index.xml") return "/sitemap-docs-index.xml";
  return undefined;
}

export function isDocsPath(pathname: string): boolean {
  const path = stripPageSuffix(pathname);
  if (isVgpuConceptPath(path)) return false;
  return DOCS_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** One lowercase `.md` suffix on a single-slash docs path. Encoded or doubled suffixes are not aliases. */
const LITERAL_MARKDOWN_PATH = /^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.md$/;

/**
 * Extensionless path for a docs-host `*.md` request that names a documentation
 * route. Catalog twins are built by `src/pages/[...slug].md.ts`.
 */
export function markdownFallbackPath(host: string, pathname: string): string | undefined {
  if (!isDocsHost(host) || !LITERAL_MARKDOWN_PATH.test(pathname)) return undefined;
  const path = pathname.slice(0, -".md".length);
  if (!isDocsPath(path) || isMarketingOnlyPath(path)) return undefined;
  return path;
}

export function isMarketingOnlyPath(pathname: string): boolean {
  const path = stripPageSuffix(pathname);
  return isVgpuConceptPath(path) || isEmbedPath(path) ||
    path === "/classic" || path === "/playground.json" ||
    path === "/try" || path.startsWith("/try/") ||
    /^\/install(?:-desktop)?(?:$|[./])/.test(path) ||
    path === "/preview-2" || isLinkPagePath(path) ||
    path === "/demos" || path.startsWith("/demos/");
}

export function routeRequest(host: string, url: URL): HostRoute {
  const path = url.pathname;

  if (SITE_ALIASES.some((alias) => alias === hostnameOf(host))) {
    const destination = new URL(url);
    destination.protocol = "https:";
    destination.host = SITE_HOST;
    destination.port = "";
    return { kind: "redirect", location: destination.href, status: 301 };
  }

  // The site serves `curl | sh` installers: plain HTTP only ever redirects.
  if (url.protocol === "http:" && (isSiteHost(host) || isDocsHost(host))) {
    const destination = new URL(url);
    destination.protocol = "https:";
    destination.port = "";
    return { kind: "redirect", location: destination.href, status: 301 };
  }

  // /sitemap.xml was a 404; the generated file is /sitemap-index.xml.
  if (path === "/sitemap.xml") {
    const destinationHost = isDocsHost(host) ? DOCS_HOST : isSiteHost(host) ? SITE_HOST : hostnameOf(host);
    return redirectOn(destinationHost, "/sitemap-index.xml", url.search);
  }

  // Stable Phux hosts the interactive playground.
  if (path === "/try" || path === "/try/" || path === "/try.html") {
    return redirectOn(SITE_HOST, "/classic", url.search, "#live-workspace");
  }
  if (path === "/try/manifest.json") {
    return redirectOn(SITE_HOST, "/playground.json", url.search);
  }

  if (isDocsHost(host)) return routeDocsHost(url);

  // Only the production marketing host bounces docs paths. Preview
  // (workers.dev) and local dev serve the whole tree so a single
  // deploy can be reviewed.
  if (isSiteHost(host) && isDocsPath(path)) {
    return redirectOn(DOCS_HOST, path, url.search);
  }
  return { kind: "asset" };
}

function routeDocsHost({ pathname, search }: URL): HostRoute {
  if (pathname === "/" || pathname === "/index.html" || pathname === "") {
    return redirectOn(DOCS_HOST, "/overview", search);
  }
  const target = htmlAliasTarget(pathname);
  if (target) return redirectOn(DOCS_HOST, target, search);
  if (isMarketingOnlyPath(pathname)) return redirectOn(SITE_HOST, pathname, search);
  return { kind: "asset" };
}

export function isEmbedPath(pathname: string): boolean {
  const path = stripPageSuffix(pathname);
  return path === "/embed" || path.startsWith("/embed/");
}

/**
 * The page behind a phux 2.0 share link, and its files (scripts/link-page.ts).
 * The link's secret is in the fragment. So this page gets nothing of the site's:
 * no counting, no other headers, no Markdown. /connect stays the pairing page,
 * and the iPhone app claims that one alone.
 */
export function isLinkPagePath(pathname: string): boolean {
  return pathname === "/connect/2" || pathname.startsWith("/connect/2/");
}

/**
 * Where that page has a name of its own. A link that lets somebody type leaves a
 * secret in the tab's storage, which every page of the same origin can read. So
 * nothing else is ever served under this name. It is not under phux.sh either,
 * whose cookies go to all names below it.
 */
export const LINK_HOST = "link.phux.computer";

/** The one file that LINK_HOST gives for PATHNAME: the page itself at /, its files beside it. */
export function linkHostAsset(pathname: string): string | undefined {
  // The assets would send index.html on to /connect/2/, which this name does not have.
  if (pathname === "/index.html") return undefined;
  return /^\/(?:[A-Za-z0-9-]+\.[a-z0-9]+)?$/.test(pathname) ? `/connect/2${pathname}` : undefined;
}

/** Pairing Universal Link. The page is noindex; the URL can carry a bearer token. */
export function isConnectPath(pathname: string): boolean {
  const path = stripPageSuffix(pathname);
  return path === "/connect" || path === "/connect/";
}

export function isVgpuConceptPath(pathname: string): boolean {
  const path = stripPageSuffix(pathname);
  return path === "/concepts/vgpu" || path.startsWith("/concepts/vgpu/");
}

function redirectOn(host: string, path: string, search: string, hash = ""): HostRoute {
  const location = new URL(path, `https://${host}`);
  location.search = search;
  if (hash) location.hash = hash;
  return { kind: "redirect", location: location.href, status: 301 };
}

function stripPageSuffix(pathname: string): string {
  if (pathname.endsWith("/index.html")) {
    const trimmed = pathname.slice(0, -"/index.html".length);
    return trimmed === "" ? "/" : trimmed;
  }
  if (pathname.endsWith(".html")) return pathname.slice(0, -".html".length);
  if (pathname.endsWith(".md")) return pathname.slice(0, -".md".length);
  return pathname;
}
