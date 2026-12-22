/**
 * https://phux.sh/preview-2 is printed by the last phux 1.x, which can't be
 * changed any more. The address has to answer with the script itself for as long
 * as anyone runs that release: never a redirect, never another page.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import handler from "./index";
import { DOCS_HOST, isDocsPath, routeRequest } from "./routes";

const root = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const SCRIPT = "#!/bin/sh\nmain() {\n  exit 1\n}\nmain \"$@\"\n";
const requested: string[] = [];
const env = {
  ASSETS: {
    fetch: async (request: Request) => {
      requested.push(new URL(request.url).pathname);
      return new Response(SCRIPT, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
    },
  },
};

describe("phux.sh/preview-2", () => {
  test("answers curl, a browser and an agent with the script's own bytes", async () => {
    for (const headers of [
      { "user-agent": "curl/8.7.1", accept: "*/*" },
      { "user-agent": "Mozilla/5.0", accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      { "user-agent": "agent", accept: "text/markdown" },
    ]) {
      for (const query of ["", "?ref=card"]) {
        requested.length = 0;
        const response = await handler.fetch(new Request(`https://phux.sh/preview-2${query}`, { headers }), env);
        expect(response.status).toBe(200);
        expect(response.headers.get("location")).toBeNull();
        expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
        expect(response.headers.get("cache-control")).toBe("public, max-age=300");
        expect(await response.text()).toBe(SCRIPT);
        expect(requested).toEqual(["/preview-2"]);
      }
    }
  });

  test("belongs to phux.sh; the docs host sends it there", () => {
    expect(isDocsPath("/preview-2")).toBe(false);
    expect(routeRequest("phux.sh", new URL("https://phux.sh/preview-2"))).toEqual({ kind: "asset" });
    expect(routeRequest(DOCS_HOST, new URL(`https://${DOCS_HOST}/preview-2`))).toEqual({
      kind: "redirect", location: "https://phux.sh/preview-2", status: 301,
    });
  });

  test("is plain text with the installers' cache rule", () => {
    const rule = (path: string) => read("public/_headers").match(new RegExp(`^${path}\\n((?:  .+\\n)+)`, "m"))?.[1];
    expect(rule("/preview-2")).toBe(`${rule("/install")}  Content-Type: text/plain; charset=utf-8\n`);
  });

  test("is linked from nowhere yet", () => {
    const pages = readdirSync(new URL("src", root), { recursive: true, encoding: "utf8" })
      .filter((path) => /\.(?:astro|ts|md)$/.test(path) && !path.startsWith("content/docs/_synced"))
      .map((path) => `src/${path}`);
    for (const path of [...pages, "public/llms.txt", "public/robots.txt"]) expect(`${path}: ${read(path).includes("/preview-2")}`).toBe(`${path}: false`);
  });
});
