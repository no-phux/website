/**
 * Concept 04, "The shared observatory": intent, state, artifacts and
 * decisions moving through one system, the live instrument beside them, and a
 * composer (the lab's, passed in the `composer` slot) to put a thought on the wire.
 */
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { formNames, liveSettings } from "../../../components/prototype/vgpu/runtime";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { fieldProps, LightField } from "../../vgpu/light-field.ts";
import { labPath } from "../../vgpu/location.ts";
import { EnvSchema, RuntimeViewSchema } from "../../vgpu/schemas.ts";
import { Wordmark } from "../../wordmark.ts";
import { FlowRail, LiveStatus } from "./pipes.ts";

const kinds = [
  { id: "intent", label: "Intent", type: "input", icon: "↗" },
  { id: "state", label: "State", type: "observe", icon: "◈" },
  { id: "artifact", label: "Artifact", type: "artifact", icon: "▧" },
  { id: "decision", label: "Needs you", type: "event", icon: "?" },
] as const;

const ObservatoryMessage = UiSchema.TaggedEnum({
  ClickedKind: { kind: Schema.String },
  ClickedApprove: {},
  ClickedReplay: {},
});

const ObservatoryDef = Html.component({
  name: "Observatory",
  props: Schema.Struct({ runtime: RuntimeViewSchema, env: EnvSchema }),
  model: Schema.Struct({ selected: Schema.String, approved: Schema.Boolean, replay: Schema.Number }),
  message: ObservatoryMessage,
  slots: ["composer"],
});

export const Observatory = ObservatoryDef.make({
  init: () => ({ selected: "intent", approved: false, replay: 0 }),
  update: {
    ClickedKind: ($, { kind }) => $.evolve({ selected: kind }),
    ClickedApprove: ($) => $.evolve({ approved: (approved) => !approved, replay: (replay) => replay + 1 }),
    ClickedReplay: ($) => $.evolve({ replay: (replay) => replay + 1 }),
  },
  view: (h, model) => {
    const { runtime, env } = h.props;
    const { state } = runtime;
    const { selected, approved, replay } = model;
    const chosen = kinds.find((k) => k.id === selected)!;
    const last = state.lastIntent;
    const live = selected === "state" || (!isBrowserConcept && selected === "intent");
    const envelopes: Record<string, unknown> = {
      intent: {
        from: last?.source || "browser",
        to: last?.action === "no_match" ? "jev" : "jev → light-instrument",
        kind: last?.action === "no_match" ? "intent.no_match" : "input",
        payload: last?.action === "no_match"
          ? { request: last.text, status: "not dispatched; scene unchanged" }
          : last ? { world: formNames[last.shape], color: last.color, speed: last.speed } : { intent: "Your next thought goes here" },
      },
      state: { from: "light-instrument", to: "all subscribed views", kind: "state", payload: { shape: state.shape, color: state.color, tick: state.ticks } },
      artifact: { from: "build-worker", to: "review-view", kind: "artifact", payload: { name: "test-results.json", mime: "application/json", status: "ready" } },
      decision: { from: "review-agent", to: "human", kind: "needs_input", payload: { question: "Apply the verified change?", status: approved ? "answered" : "waiting" } },
    };
    const form = formNames[state.shape] ?? state.shape;
    const actor = (active: boolean, icon: string, name: string, role: string) =>
      h.div.class("pipe-actor", active && "active").children(h.i.children(icon), h.span.children(name, h.small.children(role)));
    return h.div.class("observatory-v2").children(
      h.div.class("section-heading").children(
        h.div.children(h.span.class("eyebrow").children("04 / THE SHARED OBSERVATORY"), h.h1.children("More than text.", h.br, h.em.children("All on the same pipes."))),
        h.p.children("Intent, state, artifacts, decisions.", h.br, "Different things moving through one system."),
      ),
      h.div.class("observatory-shell").children(
        h.div.class("observatory-bar").children(h.span.children(h.i.class("status-dot"), "STUDIO / THE SHARED WORKSPACE"), LiveStatus(h, state, "Native scene live")),
        h.div.class("observatory-body").children(
          // A new selection or a replay draws the map again, so its packets start over.
          h.div.key(`${selected}-${replay}`).class("shared-pipe-map", `kind-${chosen.id}`).children(
            h.div.class("pipe-map-grid"),
            h.div.class("pipe-actors actors-top").children(
              actor(selected === "intent", "↗", "You", "ANY CLIENT"),
              actor(selected === "intent", "✳", "Jev", "TYPED INTENT"),
              actor(selected === "artifact", "⌁", "Build worker", "ARTIFACTS"),
            ),
            h.div.class("shared-pipe").children(
              h.div.class("shared-pipe-track").children(
                h.i.class("flowing-message").children(chosen.type, h.span.children(chosen.icon)),
                h.i.class("flowing-message message-return").children(selected === "decision" ? (approved ? "answer" : "needs_input") : "state", h.span.children("↙")),
              ),
              h.div.class("shared-pipe-label").children(h.b.children(Wordmark(h)), h.span.children("INPUT · OBSERVE · EVENTS · RESOURCES")),
            ),
            h.div.class("pipe-actors actors-bottom").children(
              actor(selected === "state" || selected === "intent", "◈", "Light instrument", "LIVE RENDER"),
              actor(selected === "decision", "?", "Review agent", "NEEDS A DECISION"),
              actor(false, "▣", "Your views", "SAME RESOURCES"),
            ),
            h.div.class("pipe-map-foot").children(
              h.span.children("ROUTING ILLUSTRATION / LIVE STATE BELOW."),
              h.button.attr("aria-label", "Replay the selected message").on("click", ObservatoryMessage.ClickedReplay()).children("↻ Replay"),
            ),
          ),
          h.aside.class("observatory-render").children(
            h.div.class("render-card-heading").children(h.span.children(h.i.class("status-dot"), "LIGHT-INSTRUMENT"), h.span.children("LIVE OUTPUT")),
            h.div.class("observatory-live-scene").children(LightField(h, { props: fieldProps({ variant: 1, settings: liveSettings(state), miniature: true, ...env }) })),
            h.div.class("render-card-caption").children(h.h2.children(form), h.span.children(`${state.color} / ${state.speed}×`)),
            h.div.class("mirrored-view").children(
              h.span.children("▯"),
              h.div.children(h.b.children("A second view"), h.p.children(`Same ${form.toLowerCase()}. Same ${state.color}. Same process.`)),
              h.a.attrs({ href: `${labPath()}?variant=instrument&controller=phone`, target: "_blank", rel: "noreferrer" }).children("↗", h.span.class("sr-only").children("Open second controller")),
            ),
          ),
        ),
        h.div.class("payload-inspector").children(
          h.div.class("payload-selection").children(
            h.span.class("eyebrow").children("SAME ROUTING. DIFFERENT MEANING."),
            h.div.children(
              kinds.map((k) =>
                h.button
                  .key(k.id)
                  .attr("aria-pressed", String(selected === k.id))
                  .on("click", ObservatoryMessage.ClickedKind({ kind: k.id }))
                  .children(h.i.class(`kind-${k.id}`), k.label, h.span.children(k.type)),
              ),
            ),
            h.p.children(live ? "Reading the actual light-instrument state and its most recent intent." : "A protocol illustration: this payload demonstrates another kind of work on the same shared fabric."),
          ),
          h.div.class("payload-code").children(
            h.div.children(h.span.children(live ? "LIVE APPLICATION TRACE" : "PROTOCOL EXAMPLE"), h.span.children(last && live ? last.id.slice(0, 12) : "phux / resource envelope")),
            h.pre.children(JSON.stringify(envelopes[selected], null, 2)),
            selected === "decision" &&
              h.button.class("approve-button").on("click", ObservatoryMessage.ClickedApprove()).children(approved ? "Answer delivered. Replay question" : "Yes, apply the verified change", h.span.children("↵")),
          ),
        ),
      ),
      h.section.class("observatory-command").children(
        h.div.children(
          h.span.class("eyebrow").children("DON'T JUST WATCH IT."),
          h.h2.children("Put a thought", h.br, h.em.children("on the wire.")),
          h.p.children(
            ...(isBrowserConcept
              ? ["Change the live scene.", h.br, "Watch input become state, across browser tabs."]
              : ["Ask Jev for a transformation.", h.br, "Watch input become state, in both views."]),
          ),
        ),
        h.slots.composer,
      ),
      FlowRail(h, runtime),
    );
  },
});
