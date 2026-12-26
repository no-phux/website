import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import {
  DOCS_HOST,
  SITE_HOST,
  isConnectPath,
  isDocsHost,
  isDocsPath,
  isMarketingOnlyPath,
  routeRequest,
} from "./routes";
import { docAliasCandidates } from "./docs-redirects";
import SYNCED_DOCS from "./synced-docs.json";

function urlOn(host: string, path: string): URL {
  return new URL(path, `https://${host}`);
}

describe("docs host detection", () => {
  test("matches the production docs hostname", () => {
    expect(isDocsHost(DOCS_HOST)).toBe(true);
    expect(isDocsHost("docs.phux.sh:443")).toBe(true);
    expect(isDocsHost("docs.preview.example")).toBe(true);
  });

  test("does not treat the marketing host or workers.dev as docs", () => {
    expect(isDocsHost(SITE_HOST)).toBe(false);
    expect(isDocsHost("www.phux.sh")).toBe(false);
    expect(isDocsHost("phux-site.account.workers.dev")).toBe(false);
    expect(isDocsHost("localhost")).toBe(false);
  });
});

describe("path classification", () => {
  test("docs prefixes include overview, guides, and search", () => {
    expect(isDocsPath("/overview")).toBe(true);
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/brand-assets"))).toEqual({ kind: "redirect", location: "https://docs.phux.sh/brand-assets", status: 301 });
    expect(isDocsPath("/quickstart/install")).toBe(true);
    expect(isDocsPath("/wire/l1")).toBe(true);
    expect(isDocsPath("/api/search.json")).toBe(true);
    expect(isDocsPath("/search.json")).toBe(true);
    expect(isDocsPath("/api/sections.json")).toBe(true);
    expect(isDocsPath("/consumers/cockpit")).toBe(true);
  });

  test("every synced phux page is served from the docs host without a hand-kept prefix", () => {
    // sync-docs rewrites synced-docs.json, so a page phux adds (e.g. /share,
    // which once failed the deploy's sitemap check) needs no edit here.
    expect(SYNCED_DOCS).toContain("/share");
    const marketing = new Set(
      readdirSync(new URL("../src/pages", import.meta.url))
        .filter((name) => !name.startsWith("["))
        .map((name) => `/${name.replace(/\.(astro|ts)$/, "")}`),
    );
    for (const path of SYNCED_DOCS) {
      expect(isDocsPath(path)).toBe(true);
      expect(isMarketingOnlyPath(path)).toBe(false);
      if (path !== "/concepts") expect(marketing.has(path)).toBe(false);
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({
        kind: "redirect",
        location: `https://${DOCS_HOST}${path}`,
        status: 301,
      });
    }
  });

  test("the agent search API keeps its query across the docs bounce", () => {
    expect(routeRequest("phux.sh", new URL("https://phux.sh/search.json?q=detach"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/search.json?q=detach",
      status: 301,
    });
  });

  test("marketing paths stay off the docs host", () => {
    expect(isDocsPath("/")).toBe(false);
    expect(isDocsPath("/embed")).toBe(false);
    expect(isDocsPath("/install")).toBe(false);
    expect(isDocsPath("/install-desktop.sh")).toBe(false);
    expect(isDocsPath("/og.png")).toBe(false);
    expect(isMarketingOnlyPath("/embed")).toBe(true);
    expect(isMarketingOnlyPath("/install.sh")).toBe(true);
    expect(isMarketingOnlyPath("/quickstart")).toBe(false);
  });
});

describe("host routing", () => {
  test("phux.computer aliases permanently redirect to HTTPS phux.sh with the URL intact", () => {
    for (const host of ["phux.computer", "www.phux.computer", "PHUX.COMPUTER:8080"]) {
      for (const path of ["/", "/install", "/overview.md?from=alias&x=a%2Fb", "/_astro/site.js", "/.well-known/apple-app-site-association", "//example.com/path?next=https%3A%2F%2Fexample.com"]) {
        const url = new URL(`http://${host}${path}`);
        expect(routeRequest(host, url)).toEqual({
          kind: "redirect", location: `https://phux.sh${path}`, status: 301,
        });
      }
    }
    expect(routeRequest("other.phux.computer", new URL("https://other.phux.computer/"))).toEqual({ kind: "asset" });
  });

  test("plain HTTP on phux.sh and docs.phux.sh redirects to HTTPS on the same host", () => {
    for (const host of [SITE_HOST, DOCS_HOST]) {
      expect(routeRequest(host, new URL(`http://${host}/install?channel=lts`))).toEqual({
        kind: "redirect", location: `https://${host}/install?channel=lts`, status: 301,
      });
    }
    expect(routeRequest(SITE_HOST, new URL("https://phux.sh/install"))).toEqual({ kind: "asset" });
  });

  test("plain HTTP on www.phux.sh redirects to HTTPS", () => {
    expect(routeRequest("www.phux.sh", new URL("http://www.phux.sh/install"))).toEqual({
      kind: "redirect", location: "https://www.phux.sh/install", status: 301,
    });
  });

  test("direct Markdown pages follow the same host split as HTML", () => {
    for (const path of ["/overview.md", "/quickstart.md", "/consumers/getting-started.md", "/wire/l1.md"]) {
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, `${path}?from=agent`))).toEqual({
        kind: "redirect", location: `https://${DOCS_HOST}${path}?from=agent`, status: 301,
      });
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({ kind: "asset" });
    }
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/.well-known/agent-skills/using-phux/SKILL.md"))).toEqual({ kind: "asset" });
  });

  test("docs.phux.sh/quickstart is a 301 to /getting-started", () => {
    for (const path of ["/quickstart", "/quickstart/", "/quickstart.html", "/quickstart/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/getting-started?from=search",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/quickstart/install?from=search"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/installation?from=search",
      status: 301,
    });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/quickstart/not-a-page"))).toEqual({ kind: "asset" });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/quickstart.md"))).toEqual({ kind: "asset" });
  });

  test("docs.phux.sh/build-on is a 301 to /building", () => {
    for (const path of ["/build-on", "/build-on/", "/build-on.html", "/build-on/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/building?from=search",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/build-on.md"))).toEqual({ kind: "asset" });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/build-on?from=search"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/build-on?from=search",
      status: 301,
    });
  });

  test("docs.phux.sh/migrate is a 301 to the config migration section", () => {
    for (const path of ["/migrate", "/migrate/", "/migrate.html", "/migrate/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/config?from=search#coming-from-another-multiplexer",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/migrate.md"))).toEqual({ kind: "asset" });
    expect(docAliasCandidates("/migrate")).toEqual(["/config"]);
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/migrate?from=search"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/migrate?from=search",
      status: 301,
    });
  });

  test("docs.phux.sh/tmux-import is a 301 to the config migration section", () => {
    for (const path of ["/tmux-import", "/tmux-import/", "/tmux-import.html", "/tmux-import/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/config?from=search#coming-from-another-multiplexer",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/tmux-import.md"))).toEqual({ kind: "asset" });
    expect(docAliasCandidates("/tmux-import")).toEqual(["/config"]);
  });

  test("docs.phux.sh/any-program-status is a 301 to /program-protocol", () => {
    for (const path of ["/any-program-status", "/any-program-status/", "/any-program-status.html", "/any-program-status/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/program-protocol?from=search",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/any-program-status.md"))).toEqual({ kind: "asset" });
  });

  test("docs.phux.sh/build-a-client is a 301 to /building", () => {
    for (const path of ["/build-a-client", "/build-a-client/", "/build-a-client.html", "/build-a-client/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=search`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/building?from=search",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/build-a-client.md"))).toEqual({ kind: "asset" });
  });

  test("docs.phux.sh/ becomes /overview", () => {
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/overview",
      status: 301,
    });
  });

  test("docs.phux.sh serves the docs tree as assets", () => {
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/overview"))).toEqual({ kind: "asset" });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/installation"))).toEqual({ kind: "asset" });
  });

  test("distributions use the docs origin for HTML and Markdown without swallowing sibling assets", () => {
    for (const path of ["/distros", "/distros.html", "/distros.md", "/distros/index.html"]) {
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, `${path}?from=guide`))).toEqual({
        kind: "redirect", location: `https://${DOCS_HOST}${path}?from=guide`, status: 301,
      });
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({ kind: "asset" });
    }
    expect(isDocsPath("/distros-old")).toBe(false);
    expect(isDocsPath("/distros.png")).toBe(false);
  });

  test("the Omarchy guide uses the docs origin without swallowing sibling assets", () => {
    for (const path of ["/omarchy", "/omarchy.md", "/omarchy/index.html"]) {
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({
        kind: "redirect", location: `https://${DOCS_HOST}${path}`, status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/omarchy.md"))).toEqual({ kind: "asset" });
    for (const path of ["/omarchy", "/omarchy/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({
        kind: "redirect", location: "https://docs.phux.sh/distros", status: 301,
      });
    }
    expect(isDocsPath("/omarchy-old")).toBe(false);
  });

  test("tmux import uses the docs origin for HTML and Markdown without swallowing sibling assets", () => {
    for (const path of ["/tmux-import", "/tmux-import/", "/tmux-import.html", "/tmux-import.md", "/tmux-import/index.html"]) {
      for (const host of [SITE_HOST, `www.${SITE_HOST}`]) {
        expect(routeRequest(host, urlOn(host, `${path}?from=keys`))).toEqual({
          kind: "redirect", location: `https://${DOCS_HOST}${path}?from=keys`, status: 301,
        });
      }
      expect(routeRequest("phux-site.account.workers.dev", urlOn(SITE_HOST, path))).toEqual({ kind: "asset" });
    }
    for (const path of ["/tmux-import", "/tmux-import/", "/tmux-import.html", "/tmux-import/index.html"]) {
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?from=keys`))).toEqual({
        kind: "redirect",
        location: "https://docs.phux.sh/config?from=keys#coming-from-another-multiplexer",
        status: 301,
      });
    }
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/tmux-import.md"))).toEqual({ kind: "asset" });
    for (const path of ["/tmux-import-old", "/tmux-import.png"]) {
      expect(isDocsPath(path)).toBe(false);
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({ kind: "asset" });
    }
  });

  test("docs.phux.sh sends installers and embed back to phux.sh", () => {
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/install"))).toEqual({
      kind: "redirect",
      location: "https://phux.sh/install",
      status: 301,
    });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/embed"))).toEqual({
      kind: "redirect",
      location: "https://phux.sh/embed",
      status: 301,
    });
  });

  test("the hero playground manifest lives on the marketing host and legacy /try redirects home", () => {
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/playground.json"))).toEqual({ kind: "asset" });
    expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, "/playground.json"))).toEqual({
      kind: "redirect",
      location: "https://phux.sh/playground.json",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/try"))).toEqual({
      kind: "redirect",
      location: "https://phux.sh/classic#live-workspace",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/try/manifest.json?from=agent"))).toEqual({
      kind: "redirect",
      location: "https://phux.sh/playground.json?from=agent",
      status: 301,
    });
    expect(isMarketingOnlyPath("/try-later")).toBe(false);
  });

  test("demo pages and media redirect only within the demos path boundary", () => {
    for (const path of [
      "/demos",
      "/demos/",
      "/demos.html",
      "/demos/index.html",
      "/demos/program-status-osc7501?from=docs",
      "/demos/program-status-osc7501.html",
      "/demos/program-status-osc7501/video.mp4",
      "/demos/program-status-osc7501/poster.webp",
      "/demos/program-status-osc7501/captions.vtt",
      "/demos/program-status-osc7501/session.cast",
    ]) {
      expect(isMarketingOnlyPath(urlOn(DOCS_HOST, path).pathname)).toBe(true);
      expect(isDocsPath(urlOn(SITE_HOST, path).pathname)).toBe(false);
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({
        kind: "redirect",
        location: `https://${SITE_HOST}${path}`,
        status: 301,
      });
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({ kind: "asset" });
      expect(routeRequest("phux-site.account.workers.dev", urlOn(SITE_HOST, path))).toEqual({ kind: "asset" });
    }
    for (const path of ["/demosphere", "/demos-old/video.mp4", "/demos.mp4"]) {
      expect(isMarketingOnlyPath(path)).toBe(false);
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, path))).toEqual({ kind: "asset" });
    }
  });

  test("phux.sh 301s docs paths onto docs.phux.sh", () => {
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/docs"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/docs",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/quickstart?from=hero"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/quickstart?from=hero",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/wire/l1"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/wire/l1",
      status: 301,
    });
    expect(routeRequest(`www.${SITE_HOST}`, urlOn(`www.${SITE_HOST}`, "/docs"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/docs",
      status: 301,
    });
  });

  test("evaluation and recovery pages use the docs origin without swallowing similarly named assets", () => {
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/performance?view=latency"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/performance?view=latency",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/troubleshooting"))).toEqual({
      kind: "redirect",
      location: "https://docs.phux.sh/troubleshooting",
      status: 301,
    });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/performance-chart.svg"))).toEqual({ kind: "asset" });
  });

  test("phux.sh keeps the landing, installers, and embed", () => {
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/"))).toEqual({ kind: "asset" });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/install"))).toEqual({ kind: "asset" });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/embed"))).toEqual({ kind: "asset" });
    expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, "/og.png"))).toEqual({ kind: "asset" });
  });

  test("workers.dev preview serves every path so a single deploy can be reviewed", () => {
    const preview = "phux-site.account.workers.dev";
    expect(routeRequest(preview, urlOn(preview, "/"))).toEqual({ kind: "asset" });
    expect(routeRequest(preview, urlOn(preview, "/overview"))).toEqual({ kind: "asset" });
    expect(routeRequest(preview, urlOn(preview, "/quickstart"))).toEqual({ kind: "asset" });
  });
});


describe("public concept gallery", () => {
  test("keeps only the VGPU concept on the marketing host, including page aliases", () => {
    for (const path of ["/concepts/vgpu", "/concepts/vgpu/", "/concepts/vgpu.html", "/concepts/vgpu/index.html", "/concepts/vgpu.md"]) {
      expect(isDocsPath(path)).toBe(false);
      expect(isMarketingOnlyPath(path)).toBe(true);
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, `${path}?variant=combo`))).toEqual({ kind: "asset" });
      expect(routeRequest(DOCS_HOST, urlOn(DOCS_HOST, `${path}?variant=combo`))).toEqual({
        kind: "redirect", location: `https://${SITE_HOST}${path}?variant=combo`, status: 301,
      });
    }
  });
  test("preserves the concepts documentation and similarly named pages", () => {
    for (const path of ["/concepts", "/concepts/sessions", "/concepts/vgpu-old", "/concepts/vgpu-notes.html"]) {
      expect(isDocsPath(path)).toBe(true);
      expect(isMarketingOnlyPath(path)).toBe(false);
      expect(routeRequest(SITE_HOST, urlOn(SITE_HOST, path))).toEqual({
        kind: "redirect", location: `https://${DOCS_HOST}${path}`, status: 301,
      });
    }
  });
});
