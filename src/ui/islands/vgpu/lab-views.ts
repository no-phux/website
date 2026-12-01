/** The light lab's own views: the collection, concept 02, and the intent composers the concepts share. */
import { formNames, liveSettings } from "../../../components/prototype/vgpu/runtime";
import { initialSettings, type SceneSettings } from "../../../components/prototype/vgpu/scene-motion";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { fieldProps, LightField } from "../../vgpu/light-field.ts";
import { labPath, urlFor, variants, type VariantItem } from "../../vgpu/location.ts";
import type { Env, RuntimeView } from "../../vgpu/schemas.ts";
import { Wordmark } from "../../wordmark.ts";
import { VgpuLabMessage, type H, type IntentSource, type Model } from "./lab-model.ts";
import { FlowRail, IntentReceipt, LiveStatus } from "./pipes.ts";

/** The collection: the five concepts, each with a miniature of its light. */
export function Gallery(h: H, env: Env) {
  return h.div.class("collection").children(
    h.section.class("collection-intro").children(
      h.span.class("eyebrow").children("PHUX / FIVE CONNECTED POSSIBILITIES"),
      h.h1.children("A common language.", h.br, h.em.children("Uncommon possibilities.")),
      h.div.children(
        h.p.children("Intent becomes input. Input becomes a world.", h.br, "Five ways to feel what phux connects."),
        h.span.class("collection-edition").children("VOLUME 03", h.br, "LIGHT / MATTER / INTENT"),
      ),
    ),
    h.div.class("collection-grid").children(variants.map((item) => GalleryCard(h, item, env))),
    h.footer.class("collection-footer").children(
      h.span.children("One shared runtime. Five points of view."),
      h.span.children(isBrowserConcept ? "Interactive concepts / browser compute / live vgpu" : "Natural-language intent / native phux / live vgpu"),
    ),
  );
}

function GalleryCard(h: H, item: VariantItem, env: Env) {
  const shape = item.id === "combo" ? 0 : item.id === "instrument" ? 1 : item.id === "machine" ? 5 : item.id === "observatory" ? 3 : 2;
  const settings: SceneSettings = { ...initialSettings, color: [...item.color], shape, speed: .4 };
  return h.a
    .key(item.id)
    .class("world-card", `card-${item.id}`)
    .attr("href", urlFor(item.id))
    .on("click", VgpuLabMessage.ClickedVariant({ variant: item.id }), { preventDefault: true })
    .children(
      h.div.class("world-visual").children(
        LightField(h, { key: item.id, props: fieldProps({ variant: item.art, settings, miniature: true, ...env }) }),
        h.span.class("world-number").children(`${item.number} /`),
        item.id === "persistence" &&
          h.div.class("mini-purposeful").children(h.span.children("studio / light-instrument"), h.p.children("you ↗ a slow amber horizon"), h.b.children("● work stays running")),
        item.id === "machine" && h.div.class("mini-fabric").children(h.span.children("studio"), h.b.children(Wordmark(h)), h.span.children("render-node")),
        item.id === "observatory" && h.div.class("mini-payloads").children(h.span.children("intent ↗"), h.span.children("◈ state"), h.span.children("▧ artifact")),
        item.id === "combo" && h.div.class("mini-combo").children(h.b.children(Wordmark(h)), h.span.children("work / play / keep going")),
        h.span.class("world-open").children("Enter experience ↗"),
      ),
      h.div.class("world-caption").children(
        h.div.children(
          h.span.class("eyebrow").children(item.number === "05" ? "THE HOMEPAGE CANDIDATE" : "AN INTERACTIVE EXPLORATION"),
          h.h2.children(item.name),
          h.p.children(item.description),
        ),
        h.span.children("↗"),
      ),
    );
}


/** Concept 02, "The living field" (or, with `?controller=phone`, a second view that sends intents to the first). */
export function IntentInstrument(h: H, model: Model, runtime: RuntimeView, env: Env) {
  const { state } = runtime;
  const settings = liveSettings(state);
  const form = formNames[state.shape] || "Event horizon";
  if (model.controller)
    return h.div.class("phone-controller").children(
      h.span.class("eyebrow").children("A SECOND VIEW / SAME PROCESS"),
      h.h1.children("A thought", h.br, "from over here."),
      h.div.class("controller-art").children(LightField(h, { props: fieldProps({ variant: 1, settings, miniature: true, ...env }) })),
      LiveStatus(h, state, "Shared light instrument"),
      IntentComposer(h, model, runtime, { source: "phone", compact: true }),
      h.p.children(
        "This controller is a separate browser view. ",
        isBrowserConcept ? "Change the scene here and watch another tab on this browser respond." : "Send an intent here and watch the main scene respond.",
      ),
      h.a.attrs({ href: `${labPath()}?variant=instrument`, target: "_blank", rel: "noreferrer" }).children("Open the main stage ↗"),
    );
  return h.div.class("intent-page").children(
    h.section.class("intent-hero").children(
      h.div.class("intent-stage").children(
        LightField(h, { props: fieldProps({ variant: 1, settings, ...env }) }),
        h.div.class("scene-axis axis-north").children("SIGNAL / IN"),
        h.div.class("scene-axis axis-east").children("LIGHT / OUT"),
      ),
      h.div.class("intent-title").children(
        h.span.class("eyebrow").children("02 / THE LIVING FIELD"),
        h.h1.children("A thought", h.br, "bends", h.br, h.em.children("the world.")),
        h.p.children("Somewhere, you ask.", h.br, "Here, the whole world changes."),
      ),
      h.div.class("live-scene-title").children(
        h.span.class("eyebrow").children("MATTER / LIGHT / INTENT"),
        // A new form draws its title again, so it animates in.
        h.h2.key(form).children(form),
        h.span.children(`${state.color} / ${state.speed}×`),
      ),
      h.div.class("intent-stage-foot").children(
        LiveStatus(h, state, "Real phux process · live optical field"),
        h.a.attrs({ href: `${labPath()}?variant=instrument&controller=phone`, target: "_blank", rel: "noreferrer" }).children("Send it from a second screen ", h.span.children("↗")),
      ),
      h.div.class("intent-dock").children(IntentComposer(h, model, runtime, { source: "browser", compact: false })),
    ),
    h.section.class("intent-understanding").children(
      FlowRail(h, runtime),
      IntentReceipt(h, runtime),
      h.div.class("intent-coda").children(
        h.h2.children("The language is yours.", h.br, h.em.children("The connection is phux.")),
        h.p.children(
          ...(isBrowserConcept
            ? ["Refractive worlds. Gravitational light. Live controls.", h.br, "Browser workers compute. GPU views follow.", h.br, "Explore native phux and Jev in the connected lab."]
            : ["Refractive worlds. Gravitational light. Your words.", h.br, "Jev interprets your intent. A persistent process applies it.", h.br, "Every attached browser follows the same scene state."]),
        ),
      ),
    ),
  );
}

/** A sentence for Jev; in the browser concept, the scene's own controls instead. */
export function IntentComposer(h: H, model: Model, runtime: RuntimeView, options: { readonly source: IntentSource; readonly compact: boolean }) {
  const { source, compact } = options;
  if (isBrowserConcept) return BrowserSceneControls(h, model);
  const draft = `${source}-${compact ? "compact" : "main"}`;
  const text = model.drafts[draft] ?? "";
  const id = `intent-${compact ? "compact" : "main"}`;
  const suggestions = compact
    ? ["A slow amber event horizon", "Liquid glass, cold and quiet"]
    : ["A slow amber event horizon", "Liquid glass, cold and quiet", "Fold light into glass architecture"];
  return h.div.class("intent-composer", compact && "composer-compact").children(
    h.div.class("composer-caption").children(
      h.span.children(h.i.class("status-dot"), `INTENT / ${source.toUpperCase()}`),
      h.span.children(runtime.pending ? "JEV IS LISTENING" : runtime.state.jevAvailable ? "JEV CONNECTED" : "JEV CONNECTION PENDING"),
    ),
    h.form.on("submit", VgpuLabMessage.SubmittedDraft({ draft, source })).children(
      h.label.attr("for", id).children("↗"),
      h.input
        .id(id)
        .attrs({ "aria-label": "Tell Jev how to transform the scene", placeholder: "What should this world become?", autocomplete: "off", maxlength: "500" })
        .value(text)
        .disabled(runtime.pending)
        .on("input", ({ value }) => VgpuLabMessage.UpdatedDraft({ draft, value })),
      h.button
        .attrs({ type: "submit", "aria-label": "Send intent to Jev" })
        .disabled(runtime.pending || !text.trim())
        .children(...(runtime.pending ? [h.span.class("thinking-orbit")] : [h.span.children("Make it happen"), "↵"])),
    ),
    h.div.class("intent-suggestions").children(
      suggestions.map((s) =>
        h.button.key(s).disabled(runtime.pending).on("click", VgpuLabMessage.ClickedSuggestion({ draft, text: s, source })).children(s, h.span.children("↗")),
      ),
    ),
    runtime.error && h.p.class("intent-error").attr("role", "alert").children(runtime.error),
  );
}

const sceneControls = [["shape torus", "Event horizon"], ["shape wave", "Liquid glass"], ["shape galaxy", "Radiance"], ["color ice", "Ice"], ["color amber", "Amber"], ["color violet", "Violet"]] as const;

function BrowserSceneControls(h: H, model: Model) {
  return h.div.class("intent-composer browser-scene-controls").children(
    h.div.class("composer-caption").children(h.span.children(h.i.class("status-dot"), "SCENE CONTROLS"), h.span.children("BROWSER CONCEPT")),
    h.div.class("intent-suggestions").children(
      sceneControls.map(([value, label]) => h.button.key(value).on("click", VgpuLabMessage.ClickedSceneControl({ command: value })).children(label, h.span.children("↗"))),
    ),
    model.controlsError && h.p.class("intent-error").attr("role", "alert").children(model.controlsError),
  );
}

/** The native fabric's own intent line, drawn in the fabric stage's `intent` slot. */
export function FabricIntent(h: H, model: Model, runtime: RuntimeView) {
  const draft = "fabric";
  const text = model.drafts[draft] ?? "";
  const send = (value: string) => VgpuLabMessage.ClickedSuggestion({ draft, text: value, source: "browser" });
  return h.form.class("vibe-input").on("submit", VgpuLabMessage.SubmittedDraft({ draft, source: "browser" })).children(
    h.label.attr("for", "fabric-intent").class("vibe-input-mark", runtime.pending && "is-thinking").children(runtime.pending ? "✳" : "Jev"),
    h.input
      .id("fabric-intent")
      .attrs({ "aria-label": "Ask Jev to change the scene", placeholder: "Make the light icy and slow…", autocomplete: "off", maxlength: "500" })
      .value(text)
      .disabled(runtime.pending)
      .on("input", ({ value }) => VgpuLabMessage.UpdatedDraft({ draft, value })),
    h.div.class("vibe-materials").children(
      h.button.class("material-glass").attrs({ type: "button", "aria-label": "Liquid glass", title: "Liquid glass" }).disabled(runtime.pending).on("click", send("Liquid glass, icy, slow and subtle")),
      h.button.class("material-horizon").attrs({ type: "button", "aria-label": "Event horizon", title: "Event horizon" }).disabled(runtime.pending).on("click", send("An amber gravitational event horizon, calm and restrained")),
      h.button.class("material-radiance").attrs({ type: "button", "aria-label": "Radiance", title: "Radiance" }).disabled(runtime.pending).on("click", send("Violet radiance, quiet and expansive")),
    ),
    h.button.class("vibe-send").attrs({ type: "submit", "aria-label": "Send to Jev", title: "Send to Jev" }).disabled(runtime.pending || !text.trim()).children("↗"),
  );
}

