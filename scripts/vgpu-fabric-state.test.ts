import { describe, expect, test } from "bun:test";
import { advancePresence, emptyPresence, expirePresence, family, ingestFabric, revealFamily, type FabricSession } from "../src/features/light-lab/runtime/fabric";
import { emptyRuntime, liveSettings, mergeRuntime, palettes } from "../src/features/light-lab/runtime/runtime";

const session = (id: string, parentSessionId: string | null = null): FabricSession => ({ id, hostId: "studio", name: id, kind: "compute", ticks: 0, paused: false, connected: true, metrics: {}, parentSessionId });

describe("fabric presence", () => {
  test("a view that leaves stays painted in its slot until its teardown expires", () => {
    const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
    let { presence, left } = advancePresence(emptyPresence<{ id: string }>(), [a, b, c]);
    expect(left).toEqual([]);
    ({ presence, left } = advancePresence(presence, [a, c]));
    expect(left).toEqual(["b"]);
    expect(presence.painted.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(presence.departing.map((item) => item.id)).toEqual(["b"]);
    presence = expirePresence(presence, "b", [a, c]);
    expect(presence.painted.map((item) => item.id)).toEqual(["a", "c"]);
    expect(presence.departing).toEqual([]);
  });

  test("a view that returns before its teardown expires is live again, and the expiry leaves it alone", () => {
    const a = { id: "a" }, b = { id: "b" };
    let { presence } = advancePresence(emptyPresence<{ id: string }>(), [a, b]);
    ({ presence } = advancePresence(presence, [a]));
    const back = advancePresence(presence, [a, b]);
    expect(back.left).toEqual([]);
    expect(back.presence.departing).toEqual([]);
    expect(expirePresence(back.presence, "b", [a, b]).painted.map((item) => item.id)).toEqual(["a", "b"]);
  });

  test("live telemetry replaces the cached object of a painted view", () => {
    const { presence } = advancePresence(advancePresence(emptyPresence<{ id: string; ticks: number }>(), [{ id: "a", ticks: 1 }]).presence, [{ id: "a", ticks: 2 }]);
    expect(presence.painted).toEqual([{ id: "a", ticks: 2 }]);
  });
});

describe("fabric exploration", () => {
  test("revealing a session shows its ancestors, and never more than five views", () => {
    const all = [session("root"), session("child", "root"), session("leaf", "child"), session("x"), session("y"), session("z")];
    expect(family("leaf", all)).toEqual(["root", "child", "leaf"]);
    expect(revealFamily([], "leaf", all)).toEqual(["root", "child", "leaf"]);
    const crowded = revealFamily(["x", "y", "z"], "leaf", all);
    expect(crowded).toHaveLength(5);
    expect(crowded).toEqual(expect.arrayContaining(["root", "child", "leaf"]));
  });

  test("a compact read keeps the recent lines it no longer sends", () => {
    const before = { hosts: [], sessions: [{ ...session("a"), recentlines: ["kept"] }] };
    expect(ingestFabric(before, { hosts: [], sessions: [session("a")] }).sessions[0]?.recentlines).toEqual(["kept"]);
  });
});

describe("scene runtime", () => {
  test("a reset stream drops old events; a continuing one keeps the last 96", () => {
    const event = (id: string) => ({ id, messageId: id, at: 0, from: "a", to: "b", type: "t", status: "s", payload: null });
    const first = mergeRuntime(emptyRuntime, { events: Array.from({ length: 90 }, (_, i) => event(`e${i}`)) }, false);
    const more = mergeRuntime(first, { events: Array.from({ length: 10 }, (_, i) => event(`f${i}`)) }, false);
    expect(more.events).toHaveLength(96);
    expect(more.events.at(-1)?.id).toBe("f9");
    expect(mergeRuntime(more, { events: [event("g")] }, true).events.map((e) => e.id)).toEqual(["g"]);
  });

  test("live settings follow the runtime's form, palette and phase", () => {
    const settings = liveSettings({ ...emptyRuntime, shape: "galaxy", color: "ice", speed: 2, sceneTime: 3 });
    expect(settings).toMatchObject({ shape: 3, color: palettes.ice, speed: 2, sceneTime: 3 });
    expect(liveSettings({ ...emptyRuntime, shape: "unknown", color: "unknown" })).toMatchObject({ shape: 0, color: palettes.amber });
  });
});
