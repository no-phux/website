import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DOCS_HOST, SITE_HOST, isConnectPath, isDocsPath, isMarketingOnlyPath, markdownFallbackPath, routeRequest } from "./routes";
import { DOC_REDIRECTS, docAliasCandidates, docsRedirects } from "./docs-redirects";

function urlOn(host: string, path: string): URL {
  return new URL(path, `https://${host}`);
}

describe("published documentation boundaries", () => {
  test("published pages stay on the docs host for every page suffix", () => {
    for (const page of ["acp", "embedding", "organization", "chat", "installation", "substrate", "public-api", "building", "build-a-client", "forwarding", "onepassword", "design-language", "agent-shims", "plugin-actions", "protocol-changes", "any-program-status", "program-protocol", "program-sequences", "host-services", "pane-command", "arrange-panes", "agent-waiting", "terminal-mcp", "tailscale", "agent-quickstart", "libghostty", "architecture-target", "architecture-end-state", "architecture-materialization", "architecture-qualification", "architecture-qualification-evidence", "chief-of-staff"]) {
      const retired = `/${page}` in DOC_REDIRECTS;
      for (const suffix of ["", "/", ".html", ".md", "/index.html"]) {
        const path = `/${page}${suffix}`;
        expect(isDocsPath(path)).toBe(true);
        expect(isMarketingOnlyPath(path)).toBe(false);
        const docsRoute = routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path));
        if (retired && suffix !== ".md") {
          expect(docsRoute.kind).toBe("redirect");
          if (docsRoute.kind === "redirect") expect(docsRoute.status).toBe(301);
        } else {
          expect(docsRoute).toEqual({ kind: "asset" });
        }
        expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({
          kind: "redirect", location: `https://${DOCS_HOST}${path}`, status: 301,
        });
      }
    }
  });
  test("installer boundaries preserve scripts without capturing installation", () => {
    for (const path of ["/install", "/install.sh", "/install-desktop", "/install-desktop.sh", "/install/example"]) {
      expect(isMarketingOnlyPath(path)).toBe(true);
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({
        kind: "redirect", location: `https://${SITE_HOST}${path}`, status: 301,
      });
    }
  });
});

test("a docs page whose name starts with install is not an installer", () => {
  expect(isMarketingOnlyPath("/install-options")).toBe(false);
  expect(isMarketingOnlyPath("/install-options.md")).toBe(false);
  expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/install-options"))).toEqual({ kind: "asset" });
});

describe("sitemap exclusions", () => {
  test("keeps the noindex pairing page out of the sitemap", () => {
    for (const path of ["/connect", "/connect/", "/connect.html", "/connect/index.html", "/connect.md"]) {
      expect(isConnectPath(path)).toBe(true);
    }
    for (const path of ["/", "/connection", "/connect-old", "/concepts/connect", "/embed", "/concepts/vgpu"]) {
      expect(isConnectPath(path)).toBe(false);
    }
    const filter = readFileSync(new URL("../astro.config.mjs", import.meta.url), "utf8")
      .match(/filter: \(page\) => ([^\n]+)/)?.[1];
    expect(filter).toContain('!new URL(page).pathname.endsWith(".md")');
    expect(filter).toContain("!isEmbedPath(new URL(page).pathname)");
    expect(filter).toContain("!isVgpuConceptPath(new URL(page).pathname)");
    expect(filter).toContain("!isConnectPath(new URL(page).pathname)");
  });
});

describe("missing markdown twins", () => {
  test("docs-host markdown URLs name the alias, and the alias names its canonical page", () => {
    expect(markdownFallbackPath(DOCS_HOST, "/quickstart/install.md")).toBe("/quickstart/install");
    expect(docAliasCandidates("/quickstart/install")).toEqual(["/installation"]);
    expect(markdownFallbackPath(DOCS_HOST, "/consumers/getting-started.md")).toBe("/consumers/getting-started");
    expect(docAliasCandidates("/consumers/getting-started")).toEqual(["/agents"]);
    expect(docAliasCandidates("/quickstart")).toEqual(["/getting-started"]);
    expect(docAliasCandidates("/build-on")).toEqual(["/building"]);
    expect(docAliasCandidates("/concepts/when-to-use")).toEqual(["/compare", "/concepts"]);
    expect(docsRedirects(true)["/concepts/when-to-use"]).toBe("/compare");
    expect(docsRedirects(false)["/concepts/when-to-use"]).toBe("/concepts");
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/concepts/when-to-use"))).toEqual({ kind: "asset" });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/concepts/when-to-use.md"))).toEqual({ kind: "asset" });
    for (const alias of Object.keys(DOC_REDIRECTS) as (keyof typeof DOC_REDIRECTS)[]) {
      const target = DOC_REDIRECTS[alias];
      const location = alias === "/migrate" || alias === "/tmux-import"
        ? `https://docs.phux.sh${target}?from=search#coming-from-another-multiplexer`
        : `https://docs.phux.sh${target}?from=search`;
      for (const path of [alias, `${alias}/`, `${alias}.html`, `${alias}/index.html`]) {
        expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
          kind: "redirect",
          location,
          status: 301,
        });
      }
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${alias}.md`))).toEqual({ kind: "asset" });
      expect(docAliasCandidates(alias)).toEqual([target]);
    }
  });

  test("leaves real misses, encoded suffixes, and other hosts alone", () => {
    expect(markdownFallbackPath(DOCS_HOST, "/quickstart/missing")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "/notes.md")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "/concepts/vgpu.md")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "/quickstart/install.MD")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "/quickstart/install%2Emd")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "/x.md.md")).toBeUndefined();
    expect(markdownFallbackPath(DOCS_HOST, "//evil.com.md")).toBeUndefined();
    expect(markdownFallbackPath(SITE_HOST, "/quickstart/install.md")).toBeUndefined();
  });
});
