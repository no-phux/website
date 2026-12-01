import { describe, expect, test } from "bun:test";
import handler, { HSTS } from "./index";
import { PAGE, assetsOf } from "./index-fixtures";

describe("HTTPS only", () => {
  test("HTTPS responses carry HSTS, redirects included", async () => {
    const page = await handler.fetch(new Request("https://phux.sh/"), assetsOf(PAGE));
    expect(page.headers.get("strict-transport-security")).toBe(HSTS);
    const moved = await handler.fetch(new Request("https://phux.sh/sitemap.xml"), assetsOf(PAGE));
    expect(moved.status).toBe(301);
    expect(moved.headers.get("strict-transport-security")).toBe(HSTS);
  });

  test("plain HTTP redirects to HTTPS without touching assets or setting HSTS", async () => {
    const response = await handler.fetch(new Request("http://phux.sh/install"), {
      ASSETS: { fetch: async () => { throw new Error("HTTP must redirect first"); } },
    });
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://phux.sh/install");
    expect(response.headers.get("strict-transport-security")).toBeNull();
  });
});
