/**
 * The vgpu light lab (/concepts/vgpu in the browser, /prototype/vgpu against
 * a native preview): five interactive concepts behind a URL-addressable
 * switcher, all reading one shared scene runtime.
 *
 * `VgpuLab` owns what the concepts share: the runtime's state (polled by the
 * `RunSceneRuntime` engine), intents and commands sent to it, the drafts of
 * every intent composer, the runtime dialog, page visibility and reduced
 * motion. Each concept with state of its own is a child component; the rest
 * are views of the runtime.
 */
import { Mount } from "@effect/ui";
import { HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { emptyRuntime, interpretIntent, mergeRuntime, postScene, type RuntimeState } from "../../../components/prototype/vgpu/runtime";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { PublishHeroHeight, RunSceneRuntime, TrackLabNavigation } from "../../vgpu/lab-engines.ts";
import { readLabLocation, urlFor, variants, type Variant } from "../../vgpu/location.ts";
import type { Env, RuntimeView } from "../../vgpu/schemas.ts";
import { Wordmark } from "../../wordmark.ts";
import { FederationStage } from "./federation-stage.ts";
import { installHookLayer } from "./install-hook.ts";
import { InterpretIntent, SendSceneCommand, ShowVariant, VgpuLabDef, VgpuLabMessage, type IntentSource, type Model } from "./lab-model.ts";
import { FabricIntent, Gallery, IntentComposer, IntentInstrument } from "./lab-views.ts";
import { LegacySuperDemo, legacySuperDemoLayer } from "./legacy-super-demo.ts";
import { LiveWorkspace } from "./live-workspace.ts";
import { NativeDialog, sendDialogCommandLayer } from "./native-dialog.ts";
import { Observatory } from "./observatory.ts";
import { PersistenceStory } from "./persistence-story.ts";

const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

/** The lab's browser services, for its island entry (VgpuLab.island.ts). */
export const vgpuLabBrowserLayer = Layer.mergeAll(
  InterpretIntent.toLayer(({ draft, text, source }) =>
    Effect.tryPromise(() => interpretIntent(text, source)).pipe(
      Effect.match({
        onSuccess: (decision) => VgpuLabMessage.SucceededInterpretIntent({ draft, decision }),
        onFailure: ({ cause }) => VgpuLabMessage.FailedInterpretIntent({ error: message(cause, "Jev is unavailable.") }),
      }),
    ),
  ),
  SendSceneCommand.toLayer(({ command }) =>
    Effect.tryPromise(() => postScene("command", { command })).pipe(
      Effect.match({
        onSuccess: () => VgpuLabMessage.SucceededSendSceneCommand(),
        onFailure: ({ cause }) => VgpuLabMessage.FailedSendSceneCommand({ error: message(cause, "Scene unavailable") }),
      }),
    ),
  ),
  ShowVariant.toLayer(({ variant }) =>
    Effect.sync(() => {
      history.pushState({}, "", urlFor(variant));
      window.scrollTo({ top: 0, behavior: "instant" });
    }),
  ),
  sendDialogCommandLayer,
  installHookLayer,
  legacySuperDemoLayer,
);

const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function" && matchMedia("(hover: none)").matches;

/** A concept starts as it would on a fresh visit: no drafts, no control errors. */
const show = (variant: Variant) => ({ variant, drafts: {}, controlsError: "" });

function interpret(model: Model, draft: string, text: string, source: IntentSource) {
  return !text.trim() || model.pending ? undefined : InterpretIntent.make({ draft, text, source });
}

export const VgpuLab = VgpuLabDef.make({
  init: () => {
    const place = readLabLocation();
    return {
      ...place,
      canShare: canShare(),
      terminalOpen: false,
      runtime: emptyRuntime,
      pending: false,
      error: "",
      controlsError: "",
      drafts: {},
      visible: true,
      reducedMotion: false,
    };
  },
  update: {
    ReadRuntime: ($, { value, reset }) => $.evolve({ runtime: mergeRuntime($.model.runtime as RuntimeState, value as Partial<RuntimeState>, reset) }),
    FailedRuntimeRead: ($) => ($.model.runtime.connected ? $.evolve({ runtime: { ...$.model.runtime, connected: false } }) : $.model),
    ChangedVisibility: ($, { visible }) => $.evolve({ visible }),
    ChangedReducedMotion: ($, { reduced }) => $.evolve({ reducedMotion: reduced }),
    ClickedVariant: ($, { variant }) => $.evolve(show(variant)).run(ShowVariant.make({ variant })),
    PressedArrow: ($, { step }) => {
      const index = variants.findIndex((item) => item.id === $.model.variant);
      const variant = variants[(index + step + variants.length) % variants.length]!.id;
      return $.evolve(show(variant)).run(ShowVariant.make({ variant }));
    },
    PoppedHistory: ($, { variant }) => $.evolve(show(variant)),
    ClickedRuntime: ($) => $.evolve({ terminalOpen: true }),
    RequestedTerminal: ($) => $.evolve({ terminalOpen: true }),
    RequestedCloseTerminal: ($) => $.evolve({ terminalOpen: false }),
    UpdatedDraft: ($, { draft, value }) => $.evolve({ drafts: (drafts) => ({ ...drafts, [draft]: value }) }),
    SubmittedDraft: ($, { draft, source }) => {
      const command = interpret($.model, draft, $.model.drafts[draft] ?? "", source);
      return command ? $.evolve({ pending: true, error: "" }).run(command) : $.model;
    },
    ClickedSuggestion: ($, { draft, text, source }) => {
      const command = interpret($.model, draft, text, source);
      return command ? $.evolve({ pending: true, error: "" }).run(command) : $.model;
    },
    SucceededInterpretIntent: ($, { draft, decision }) =>
      $.evolve({ pending: false, runtime: { ...$.model.runtime, lastIntent: decision }, drafts: (drafts) => ({ ...drafts, [draft]: "" }) }),
    FailedInterpretIntent: ($, { error }) => $.evolve({ pending: false, error }),
    ClickedSceneControl: ($, { command }) => $.run(SendSceneCommand.make({ command })),
    SucceededSendSceneCommand: ($) => $.evolve({ controlsError: "" }),
    FailedSendSceneCommand: ($, { error }) => $.evolve({ controlsError: error }),
  },
  subscriptions: () => [
    HtmlSubscription.onVisibility((visible) => VgpuLabMessage.ChangedVisibility({ visible })),
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reduced) => VgpuLabMessage.ChangedReducedMotion({ reduced })),
  ],
  view: (h, model) => {
    const { variant, controller, embedded, terminalOpen } = model;
    const runtime: RuntimeView = { state: model.runtime, pending: model.pending, error: model.error };
    const env: Env = { reducedMotion: model.reducedMotion, visible: model.visible };
    const all = VgpuLabMessage.ClickedVariant({ variant: "all" });
    const main = h.main.id("lab-main");
    return h.div
      .class("light-lab", `variant-${variant}`, controller && "is-controller", embedded && "embedded-home")
      .onMount(RunSceneRuntime({ visible: model.visible }).pipe(
        Mount.map((read) => ("failed" in read ? VgpuLabMessage.FailedRuntimeRead() : VgpuLabMessage.ReadRuntime({ value: read.value, reset: read.reset }))),
      ))
      .children(
        h.a.class("lab-skip").attr("href", "#lab-main").children("Skip to experience"),
        h.header
          .class("lab-nav")
          .onMount(TrackLabNavigation({ arrows: !terminalOpen && variant !== "combo" }).pipe(
            Mount.map((event) => ("step" in event ? VgpuLabMessage.PressedArrow({ step: event.step }) : VgpuLabMessage.PoppedHistory({ variant: event.variant }))),
          ))
          .children(
            h.a.class("lab-brand").attr("href", urlFor("all")).on("click", all, { preventDefault: true }).children(
              Wordmark(h),
              h.span.children("/"),
              h.small.children(controller ? "remote thought" : "light lab"),
            ),
            h.nav.attr("aria-label", "Lab navigation").children(
              h.a.attr("href", urlFor("all")).on("click", all, { preventDefault: true }).children(variant === "combo" ? "Archive ↗" : "The collection"),
              h.a.attrs({ href: "https://docs.phux.sh/overview", target: "_blank", rel: "noreferrer" }).children("Docs ↗"),
              h.button.class("nav-live").on("click", VgpuLabMessage.ClickedRuntime()).children(
                h.i.class("status-dot"),
                isBrowserConcept ? "Runtime" : "Native terminal",
                " ",
                h.span.children("↗"),
              ),
            ),
          ),
        (embedded ? main.onMount(PublishHeroHeight({})) : main).children(
          variant === "all" && Gallery(h, env),
          variant === "persistence" &&
            PersistenceStory(h, { props: { runtime, env }, onEmit: { RequestedTerminal: () => VgpuLabMessage.RequestedTerminal() } }),
          variant === "instrument" && IntentInstrument(h, model, runtime, env),
          variant === "machine" && FederationStage(h, { props: { runtime, env } }),
          variant === "observatory" &&
            Observatory(h, { props: { runtime, env }, slots: { composer: IntentComposer(h, model, runtime, { source: "browser", compact: true }) } }),
          variant === "combo" &&
            (isBrowserConcept
              ? LiveWorkspace(h, { props: { runtime, env, canShare: model.canShare } })
              : LegacySuperDemo(h, {
                  props: { runtime, env, controls: model.controls, perf: model.perf },
                  slots: { intent: FabricIntent(h, model, runtime) },
                  onEmit: { RequestedTerminal: () => VgpuLabMessage.RequestedTerminal() },
                })),
        ),
        variant !== "all" && !controller &&
          h.nav.class("prototype-switcher").attr("aria-label", "Compare landing concepts").children(
            h.button.class("switch-arrow").attr("aria-label", "Previous concept").on("click", VgpuLabMessage.PressedArrow({ step: -1 })).children("←"),
            variants.map((item) =>
              h.button
                .key(item.id)
                .attr("aria-current", variant === item.id ? "page" : undefined)
                .on("click", VgpuLabMessage.ClickedVariant({ variant: item.id }))
                .children(h.span.children(item.number), h.b.children(item.short)),
            ),
            h.button.class("switch-arrow").attr("aria-label", "Next concept").on("click", VgpuLabMessage.PressedArrow({ step: 1 })).children("→"),
          ),
        NativeDialog(h, { props: { open: terminalOpen, runtime, env }, onEmit: { RequestedClose: () => VgpuLabMessage.RequestedCloseTerminal() } }),
      );
  },
});
