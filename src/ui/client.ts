/**
 * The browser entry for Effect UI islands. Every `[data-fluid-island]` that
 * src/ui/render.ts wrote is hydrated with its own module, so a page downloads
 * only the islands it shows. Hydration adopts the server's nodes; links and
 * native forms in them already work before it finishes.
 */
import { HtmlHydrate } from "@effect/ui/html";
import type { Renderer } from "@effect/ui";
import { Effect, Layer } from "effect";
import type { IslandName } from "./islands.ts";
import { CONSENT_OPEN_EVENT } from "./islands/consent-events.ts";
import { instrument } from "../lib/consent.ts";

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
    const [{ InstallDock, requestBetaLayer }, copy] = await Promise.all([import("./islands/install-dock.ts"), copyLayer()]);
    return (container, state) =>
      HtmlHydrate.hydrate(InstallDock, HtmlHydrate.decodeProps(InstallDock, state), container, state, { head: false }).pipe(
        Layer.provide(Layer.mergeAll(copy, requestBetaLayer)),
      );
  },
};

function isIsland(name: string | undefined): name is IslandName {
  return name !== undefined && name in hydrators;
}

async function hydrate(container: HTMLElement) {
  const name = container.dataset.fluidIsland;
  const script = container.nextElementSibling;
  if (!isIsland(name) || !(script instanceof HTMLScriptElement) || !script.hasAttribute("data-fluid-state")) return;
  container.dataset.fluidHydrated = "";
  const state = JSON.parse(script.textContent ?? "{}") as Renderer.State;
  const island = (await hydrators[name]())(container, state);
  Effect.runFork(Layer.launch(island).pipe(Effect.tapCause((cause) => Effect.logError(`island ${name}`, cause))));
}

function hydrateAll() {
  for (const container of document.querySelectorAll<HTMLElement>("[data-fluid-island]:not([data-fluid-hydrated])")) {
    void hydrate(container);
  }
}

// "Privacy choices" controls live outside the consent island; they reach it as
// a document event (src/ui/islands/consent.ts).
document.addEventListener("click", (event) => {
  const opener = (event.target as Element | null)?.closest?.("[data-consent-open]");
  if (!opener) return;
  event.preventDefault();
  document.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
});

// Consent-gated measurement: a no-op until the visitor chooses "Allow".
instrument();
hydrateAll();
// Documentation pages swap documents in place (Astro's ClientRouter).
document.addEventListener("astro:page-load", hydrateAll);
