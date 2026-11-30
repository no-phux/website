/**
 * Hydration for the Effect UI islands, loaded by src/ui/client.ts only when a
 * page has an island to start. This module (and the Effect runtime it pulls
 * in) never loads on a page whose islands all stay static.
 */
import { HtmlHydrate } from "@effect/ui/html";
import type { Renderer } from "@effect/ui";
import { Effect, Layer } from "effect";
import type { IslandName } from "./islands.ts";

type Hydrator = (container: Element, state: Renderer.State) => Layer.Layer<never, unknown>;

const copyLayer = () =>
  import("../vendor/effect-ui/fluid/input-copy.ts").then(({ createInputCopyLayer }) => createInputCopyLayer(document, navigator));

const hydrators: Record<IslandName, () => Promise<Hydrator>> = {
  SiteNav: async () => {
    const { SiteNav } = await import("./islands/site-nav.ts");
    return (container, state) =>
      HtmlHydrate.hydrate(SiteNav, HtmlHydrate.decodeProps(SiteNav, state), container, state, { head: false });
  },
  Consent: async () => {
    const { Consent, consentBrowserLayer } = await import("./islands/consent.ts");
    return (container, state) =>
      HtmlHydrate.hydrate(Consent, HtmlHydrate.decodeProps(Consent, state), container, state, { head: false }).pipe(
        Layer.provide(consentBrowserLayer),
      );
  },
  CopyCommand: async () => {
    const [{ InputCopy }, copy] = await Promise.all([import("../vendor/effect-ui/fluid/input-copy.ts"), copyLayer()]);
    return (container, state) =>
      HtmlHydrate.hydrate(InputCopy, HtmlHydrate.decodeProps(InputCopy, state), container, state, { head: false }).pipe(
        Layer.provide(copy),
      );
  },
  InstallDock: async () => {
    const [{ InstallDock, installDockBrowserLayer }, copy] = await Promise.all([import("./islands/install-dock.ts"), copyLayer()]);
    return (container, state) =>
      HtmlHydrate.hydrate(InstallDock, HtmlHydrate.decodeProps(InstallDock, state), container, state, { head: false }).pipe(
        Layer.provide(Layer.mergeAll(copy, installDockBrowserLayer)),
      );
  },
};

/** Adopts the server's nodes for one island and runs it until the page goes. */
export async function hydrateIsland(name: IslandName, container: Element, state: Renderer.State) {
  const island = (await hydrators[name]())(container, state);
  Effect.runFork(Layer.launch(island).pipe(Effect.tapCause((cause) => Effect.logError(`island ${name}`, cause))));
}
