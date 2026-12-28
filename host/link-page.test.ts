/**
 * https://phux.sh/connect/2/ is the page behind a phux 2.0 share link. The link's
 * secret is in the fragment, so nothing of the site may come near that page.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import handler, { type Env } from "./index";
import { CLAIMED_PATHS } from "./pairing";
import { readLock } from "../scripts/link-page";
import { DOCS_HOST, isConnectPath, isDocsPath, isLinkPagePath, LINK_HOST, routeRequest } from "./routes";

const HTML = "<!doctype html><title>phux</title>";
const asked: string[] = [];
const touched: string[] = [];
const env: Env = {
  ASSETS: {
    fetch: async (request) => {
      asked.push(new URL(request.url).pathname);
      return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
    },
  },
  // Any use of either is a visit that somebody counts.
  get TELEMETRY() { touched.push("telemetry"); return undefined; },
  get ANALYTICS() { touched.push("analytics"); return undefined; },
};
const get = (path: string, accept = "text/html") => handler.fetch(new Request(`https://phux.sh${path}`, { headers: { accept } }), env);

describe("phux.sh/connect/2/", () => {
  test("gives its files as they are and counts nothing", async () => {
    for (const path of ["/connect/2/", "/connect/2/phux.js", "/connect/2/phux.wasm", "/connect/2/none"]) {
      for (const accept of ["text/html", "text/markdown"]) {
        asked.length = touched.length = 0;
        const response = await get(`${path}?url=wss%3A%2F%2Fmini.example%3A8787`, accept);
        expect(await response.text()).toBe(HTML);
        expect([...response.headers.keys()].sort()).toEqual(["cache-control", "content-type", "strict-transport-security"]);
        expect(asked).toEqual([path]);
        expect(touched).toEqual([]);
      }
    }
  });

  test("the pairing page beside it stays what it was", async () => {
    touched.length = 0;
    const response = await get("/connect?url=wss%3A%2F%2Fmini.example%3A8787");
    expect(response.headers.get("link")).toContain("api-catalog");
    expect(touched).toContain("telemetry");
    expect(isConnectPath("/connect")).toBe(true);
    for (const path of ["/connect", "/connect/", "/connect/20", "/connect.html"]) expect(isLinkPagePath(path)).toBe(false);
    // The iPhone app takes pairing links. A share link opens in the browser.
    expect(CLAIMED_PATHS).toEqual(["/connect", "/connect?*"]);
  });

  test("belongs to phux.sh; the docs host sends it there", () => {
    expect(isDocsPath("/connect/2/")).toBe(false);
    expect(routeRequest(DOCS_HOST, new URL(`https://${DOCS_HOST}/connect/2/?url=a`))).toEqual({
      kind: "redirect", location: "https://phux.sh/connect/2/?url=a", status: 301,
    });
  });

  test("its headers refuse frames, referrers and indexes, and a new page is seen at once", () => {
    const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
    const rule = (path: string) => `${headers.split(`\n${path}\n`)[1]?.split("\n\n")[0]}\n`;
    for (const line of [
      "Content-Security-Policy: frame-ancestors 'none'", "Cross-Origin-Opener-Policy: same-origin",
      "Referrer-Policy: no-referrer", "X-Content-Type-Options: nosniff", "X-Robots-Tag: noindex",
    ]) expect(rule("/connect/2/*")).toContain(`  ${line}\n`);
    // Set twice, it would be joined.
    expect(rule("/connect/2/*")).not.toContain("Cache-Control");
    // Else Cloudflare puts its analytics script into the page. A file that may not be changed is not compressed.
    expect(rule("/connect/2/")).toBe("  Cache-Control: no-cache, no-transform\n");
    for (const files of ["phux.*", "PaperMono-*", "JetBrainsMono-*"]) expect(rule(`/connect/2/${files}`).trim()).toBe("Cache-Control: no-cache");
    // Large, and hardly ever another one.
    expect(rule("/connect/2/Icons.*").trim()).toBe("Cache-Control: public, max-age=604800, stale-while-revalidate=86400");
    // A file that a newer page brings needs a rule before it is served.
    const rules = [...headers.matchAll(/^\/connect\/2\/(.+)\*$/gm)].map((found) => found[1]!);
    for (const name of Object.keys(readLock().files).filter((name) => name !== "index.html"))
      expect([name, rules.filter((start) => name.startsWith(start)).length]).toEqual([name, 1]);
  });
});

describe("the page on a name of its own", () => {
  const at = (path: string, scheme = "https") => handler.fetch(new Request(`${scheme}://${LINK_HOST}${path}`), env);

  test("gives the page and its files, and counts nothing", async () => {
    for (const [path, asset] of [["/", "/connect/2/"], ["/?url=wss%3A%2F%2Fmini.example", "/connect/2/"], ["/phux.js", "/connect/2/phux.js"]] as const) {
      asked.length = touched.length = 0;
      expect((await at(path)).status).toBe(200);
      expect(asked).toEqual([asset]);
      expect(touched).toEqual([]);
    }
  });

  test("has nothing else of the site, whatever the path", async () => {
    asked.length = touched.length = 0;
    for (const path of ["/connect", "/connect/2/", "/index.html", "/mcp", "/overview", "/install", "/_astro/a.js", "/api/telemetry", "/.well-known/apple-app-site-association", "/..%2findex.html", "//phux.js"])
      expect([path, (await at(path)).status]).toEqual([path, 404]);
    expect(asked).toEqual([]);
    expect(touched).toEqual([]);
  });

  test("is outside of phux.sh, whose cookies go to every name below it", async () => {
    expect(LINK_HOST.endsWith(".phux.sh")).toBe(false);
    const plain = await at("/?url=a", "http");
    expect([plain.status, plain.headers.get("location")]).toEqual([301, `https://${LINK_HOST}/?url=a`]);
  });
});
