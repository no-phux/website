import { describe, expect, test } from "bun:test";
import handler from "./index";
import { PAGE, assetsOf } from "./index-fixtures";
import { rotationPayload } from "./tripwire-fixtures";

describe("tripwire traps", () => {
  test("missing, unavailable, or invalid ops policy leaves misses and assets alone", async () => {
    const pending: Promise<unknown>[] = [];
    for (const ANALYTICS of [undefined,
      { fetch: async () => new Response(null, { status: 503 }) },
      { fetch: async () => Response.json({ payload: { envBody: "must not serve" } }) },
    ]) {
      const response = await handler.fetch(new Request("https://phux.sh/fixture/settings"), {
        ASSETS: { fetch: async () => new Response("ordinary miss", { status: 404 }) },
        ANALYTICS,
      }, { waitUntil: (promise) => pending.push(promise) });
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("ordinary miss");
      expect(response.headers.get("x-phux-rev")).toBeNull();
    }
    await Promise.all(pending);
  });

  test("a bait path springs the trap and reports a tripwire envelope", async () => {
    const pending: Promise<unknown>[] = [];
    const events: Array<Record<string, unknown>> = [];
    const response = await handler.fetch(
      new Request("https://phux.sh/fixture/repo/config", {
        headers: { "user-agent": "zgrab/1.0" },
      }),
      {
        ...assetsOf(PAGE),
        ANALYTICS: {
          fetch: async (request: Request) => {
            if (new URL(request.url).pathname === "/api/bait/current") return Response.json(rotationPayload());
            const batch = (await request.json()) as { events: typeof events };
            events.push(...batch.events);
            return new Response(null, { status: 204 });
          },
        },
      },
      {
        waitUntil: (promise) => {
          pending.push(promise);
        },
      },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("synthetic repository response");
    await Promise.all(pending);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "tripwire",
      trap: "git",
      path: "/fixture/repo/config",
      ua: "zgrab/1.0",
    });
  });

  test("legitimate pages never trip the wire", async () => {
    const response = await handler.fetch(
      new Request("https://phux.sh/", {
        headers: { accept: "text/html" },
      }),
      assetsOf(PAGE),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/html");
  });
});
