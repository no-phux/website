import { describe, expect, test } from "bun:test";
import { Effect, Fiber, Queue, Schema, Stream } from "effect";
import { engineMount } from "../src/ui/engine";

type Node = { readonly id: string };
type Issued = { run: (node: Node, args: unknown, changes: Stream.Stream<unknown>, send: (result: unknown) => Effect.Effect<void>) => Effect.Effect<void> };

/** Runs a mount's body as Effect UI's host does: args, a changes Stream, a sink for results. */
function drive(mount: unknown, node: Node, args: unknown) {
  return Effect.gen(function* () {
    const changes = yield* Queue.unbounded<unknown>();
    yield* Queue.offer(changes, args);
    const sent: unknown[] = [];
    const fiber = yield* Effect.forkDetach(
      (mount as Issued).run(node, args, Stream.fromQueue(changes), (result) => Effect.sync(() => void sent.push(result))),
    );
    return { changes, sent, fiber };
  });
}

const tick = Effect.promise(() => new Promise((resolve) => setTimeout(resolve, 5)));

describe("engineMount", () => {
  test("acquires on mount, forwards events, applies new args, releases when the element goes", async () => {
    const log: string[] = [];
    const Engine = engineMount("TestEngine", { args: { hue: Schema.Number } }, {
      acquire: (node: Node, { hue }, emit: (event: string) => void) => {
        log.push(`acquire ${node.id} ${hue}`);
        emit(`ready ${hue}`);
        return { node };
      },
      update: (_, { hue }) => void log.push(`update ${hue}`),
      release: ({ node }) => void log.push(`release ${node.id}`),
    });

    const sent = await Effect.runPromise(
      Effect.gen(function* () {
        const run = yield* drive(Engine({ hue: 1 }), { id: "canvas" }, { hue: 1 });
        yield* tick;
        yield* Queue.offer(run.changes, { hue: 2 });
        yield* tick;
        expect(log).toEqual(["acquire canvas 1", "update 2"]);
        yield* Fiber.interrupt(run.fiber);
        return run.sent;
      }),
    );
    expect(log).toEqual(["acquire canvas 1", "update 2", "release canvas"]);
    expect(sent).toEqual(["ready 1"]);
  });

  test("an element that goes during an async acquire still releases what it started", async () => {
    const log: string[] = [];
    let finish: (handle: string) => void = () => {};
    const Engine = engineMount("TestAsyncEngine", { args: {} }, {
      acquire: () => new Promise<string>((resolve) => (finish = resolve)),
      release: async (handle) => void log.push(`release ${handle}`),
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const run = yield* drive(Engine({}), { id: "gpu" }, {});
        yield* tick;
        const stopping = yield* Effect.forkDetach(Fiber.interrupt(run.fiber));
        yield* tick;
        expect(log).toEqual([]);
        finish("device");
        yield* Fiber.join(stopping);
      }),
    );
    expect(log).toEqual(["release device"]);
  });
});
