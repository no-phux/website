import { describe, expect, test } from "bun:test";
import handler from "./index";

describe("not-found page", () => {
  const NOT_FOUND = "<!doctype html><title>phux — Page not found</title><h1>Page not found</h1>";
  const assets = {
    fetch: async (request: Request) => {
      if (new URL(request.url).pathname === "/404") {
        return new Response(request.method === "HEAD" ? null : NOT_FOUND, { headers: { "content-type": "text/html" } });
      }
      return new Response(null, { status: 404 });
    },
  };

  test("a missing path on either host serves the branded page with status 404", async () => {
    for (const host of ["phux.sh", "docs.phux.sh"]) {
      const response = await handler.fetch(new Request(`https://${host}/definitely-missing`), { ASSETS: assets });
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(response.headers.get("vary")).toContain("Accept");
      expect(await response.text()).toContain("Page not found");
    }
  });

  test("a missing page can be read as Markdown without losing its status", async () => {
    const response = await handler.fetch(
      new Request("https://docs.phux.sh/hoooks", { headers: { accept: "text/markdown" } }),
      { ASSETS: assets },
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(await response.text()).toContain("Page not found");
  });

  test("non-GET misses and a missing 404 asset keep the original response", async () => {
    const post = await handler.fetch(new Request("https://phux.sh/missing", { method: "POST" }), { ASSETS: assets });
    expect(post.status).toBe(404);
    expect(await post.text()).toBe("");
    const bare = await handler.fetch(new Request("https://phux.sh/missing"), {
      ASSETS: { fetch: async () => new Response("ordinary miss", { status: 404 }) },
    });
    expect(bare.status).toBe(404);
    expect(await bare.text()).toBe("ordinary miss");
  });
});
