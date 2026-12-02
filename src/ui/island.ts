/**
 * The browser half of an island (EFFECT_UI.md, "Patterns"). An island entry,
 * `<Name>.island.ts` beside its feature, default-exports `defineIsland(Component,
 * browserLayer)`. src/ui/client.ts loads the entry only when the island
 * starts, so this module and the Effect runtime stay off pages that never
 * start one.
 *
 * A server-rendered island (`renderIsland`) is hydrated: Effect UI adopts the
 * server's nodes. A client-only island (`renderClientOnly`) is mounted fresh
 * over its fallback. Either way the island runs in its own fiber until
 * client.ts stops it (its container left the document), which closes its
 * Scope and runs every mount's release.
 */
import type { Component, Renderer, View } from "@effect/ui";
import { BrowserHost, type Html, HtmlHydrate } from "@effect/ui/html";
import { Effect, Fiber, Layer, type Schema } from "effect";
import type { IslandMode, IslandStart } from "./islands.ts";

type IslandComponent<Name extends string, Props, Model, Msg, Events, R, V extends View.Elements> = Component.Members<
  Name,
  Props,
  Model,
  Msg,
  Events,
  R,
  V,
  any
> &
  BrowserHost.HtmlRoot<V> & { readonly props: Schema.Codec<Props, any> };

/** The services a component needs beyond the host: the browser Layer must provide them. */
type Needs<R> = Exclude<R, Html.Host>;

/**
 * An island entry's default export. Pass the Layer of browser services the
 * component's Commands and mounts need (the type requires it when they need
 * any); the server render provides stubs for the same services instead.
 */
export function defineIsland<Name extends string, Props, Model, Msg, Events, R, V extends View.Elements>(
  component: IslandComponent<Name, Props, Model, Msg, Events, R, V>,
  ...layer: [Needs<R>] extends [never] ? [] : [Layer.Layer<Needs<R>, unknown>]
): IslandStart {
  const services = (layer[0] ?? Layer.empty) as Layer.Layer<Needs<R>, unknown>;
  return (container, state, mode) => {
    const decoded = HtmlHydrate.decodeProps(component, state as Renderer.State);
    const island =
      mode === "client"
        ? mount(component, decoded, container)
        : HtmlHydrate.hydrate(component, decoded, container, state as Renderer.State, { head: false });
    const running: Layer.Layer<never, unknown> = island.pipe(Layer.provide(services));
    return run(container.getAttribute("data-fluid-island") ?? "island", running);
  };
}

function mount<Name extends string, Props, Model, Msg, Events, R, V extends View.Elements>(
  component: IslandComponent<Name, Props, Model, Msg, Events, R, V>,
  props: Effect.Effect<Props, Schema.SchemaError>,
  container: Element,
) {
  // The fallback goes once the component has something to show in its place.
  return Layer.unwrap(
    Effect.sync(() => {
      container.replaceChildren();
      return BrowserHost.mount(component, Effect.orDie(props), container, { head: false });
    }),
  );
}

function run(name: string, island: Layer.Layer<never, unknown>) {
  const fiber = Effect.runFork(Layer.launch(island).pipe(Effect.tapCause((cause) => Effect.logError(`island ${name}`, cause))));
  return () => void Effect.runFork(Fiber.interrupt(fiber));
}

export type { IslandMode };
