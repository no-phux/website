/**
 * An imperative engine (a canvas loop, a WebGPU scene, the ghostty-vt
 * terminal, a WebSocket client) driven by an Effect UI element
 * (EFFECT_UI.md, "Patterns").
 *
 * `engineMount` is an Effect UI mount (`Mount.makeStream`) with the lifecycle
 * spelled out: `acquire` runs once the element is in the document, `update`
 * on each later change of the mount's args, and `release` when the element
 * leaves (its component re-renders without it, or the island stops). An
 * `acquire` that is still loading (a WASM module, a GPU device) is never cut
 * short: `release` runs as soon as it finishes. `emit` sends an engine event
 * to the component; map it to a message in the view with `Mount.map`.
 *
 * ```ts
 * const DrawScene = engineMount("DrawScene", { args: { hue: Schema.Number } }, {
 *   acquire: (canvas: HTMLCanvasElement, { hue }, emit) => startScene(canvas, hue, (fps) => emit(fps)),
 *   update: (scene, { hue }) => scene.setHue(hue),
 *   release: (scene) => scene.dispose(),
 * });
 * // In a view:
 * h.canvas.onMount(DrawScene({ hue: h.model.hue }).pipe(Mount.map((fps) => Message.MeasuredFps({ fps }))))
 * ```
 *
 * Mounts never run on the server: the server renders the element (and any
 * fallback children) only.
 */
import { type Command, Mount } from "@effect/ui";
import { Effect, Queue, Stream } from "effect";

export interface Engine<Node, Args, Handle, Event> {
  /** Starts the engine on the element. May return a promise (an async load). */
  readonly acquire: (node: Node, args: Args, emit: (event: Event) => void) => Handle | PromiseLike<Handle>;
  /** Applies new args; without it the engine keeps the args it started with. */
  readonly update?: (handle: Handle, args: Args) => void;
  /** Stops the engine: listeners, timers, sockets, GPU resources. */
  readonly release: (handle: Handle) => void | PromiseLike<void>;
}

const settle = <A>(value: A | PromiseLike<A>): Effect.Effect<A> =>
  value !== null && typeof value === "object" && "then" in value && typeof value.then === "function"
    ? Effect.promise(() => Promise.resolve(value))
    : Effect.succeed(value as A);

/** A mount that owns an engine's lifetime on one element. */
export const engineMount = <const Name extends string, const In extends Command.ArgsInput, Node, Handle, Event = never>(
  name: Name,
  options: { readonly args: In },
  engine: Engine<Node, Command.ArgsOf<In>, Handle, Event>,
) =>
  Mount.makeStream(name, options, (node: Node, args, changes) =>
    Stream.callback<Event>((queue) =>
      Effect.gen(function* () {
        const handle = yield* Effect.acquireRelease(
          Effect.suspend(() => settle(engine.acquire(node, args, (event) => Queue.offerUnsafe(queue, event)))),
          (handle) => Effect.suspend(() => settle(engine.release(handle))),
        );
        const update = engine.update;
        if (!update) return;
        yield* changes.pipe(
          // `changes` starts with the args `acquire` already had.
          Stream.drop(1),
          Stream.runForEach((next) => Effect.sync(() => update(handle, next))),
          Effect.forkScoped,
        );
      }),
    ),
  );
