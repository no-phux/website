import { describe, expect, test } from "bun:test";
import handler from "./index";

describe("not-found page", () => {
  test("a miss keeps status 404 and the 404 page body, with the HTML headers", async () => {
    const page = "<!doctype html><html><body><main><h1>Page not found</h1><p>No page here.</p></main></body></html>";
    const env = { ASSETS: { fetch: async () => new Response(page, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }) } };
    const html = await handler.fetch(new Request("https://phux.sh/nope-xyz"), env);
    expect(html.status).toBe(404);
    expect(html.headers.get("vary")).toContain("Accept");
    expect(await html.text()).toContain("Page not found");
    const markdown = await handler.fetch(new Request("https://docs.phux.sh/hoooks", { headers: { accept: "text/markdown" } }), env);
    expect(markdown.status).toBe(404);
    expect(markdown.headers.get("content-type")).toContain("text/markdown");
    expect(await markdown.text()).toContain("Page not found");
  });
});
