/**
 * Concept 03, "A federation of possibilities": four workloads on two hosts,
 * one envelope to reach any of them, and a message you can follow from the
 * client through phux to the workload.
 */
import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { initialSettings } from "../../../components/prototype/vgpu/scene-motion";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { engineMount } from "../../engine.ts";
import { fieldProps, LightField } from "../../vgpu/light-field.ts";
import { EnvSchema, RuntimeViewSchema } from "../../vgpu/schemas.ts";
import { Wordmark } from "../../wordmark.ts";
import { LiveStatus } from "./pipes.ts";

const workloads = [
  { id: "render", name: "Light instrument", kind: "RENDER", host: "render-node", icon: "◈", input: { shape: "helix", color: "ice" }, result: "scene.state", note: "A visual workload. Typed inputs become light; scene state comes back to its views." },
  { id: "agent", name: "Jev", kind: "INTELLIGENCE", host: "studio", icon: "✳", input: { intent: "make it a little more cosmic" }, result: "decision.ready", note: "A semantic workload. Natural language goes in; a typed decision returns." },
  { id: "build", name: "Build & verify", kind: "PROCESS", host: "studio", icon: "⌁", input: { command: "cargo test" }, result: "process.output", note: "A familiar workload. A process receives input, produces output, and reports when it exits." },
  { id: "play", name: "Orbital playground", kind: "PLAY", host: "render-node", icon: "◎", input: { gravity: .4, tempo: 1.2 }, result: "simulation.state", note: "A playful workload. The same routing model can carry simulation controls and state." },
] as const;
const envelopeTypes = ["input", "observe", "event", "artifact"];
const settings = { ...initialSettings, color: [.29, .72, .77] as [number, number, number], speed: .25 };
const leftRoute = "M500 55 V300 Q500 330 460 330 H270 V395";
const rightRoute = "M500 55 V300 Q500 330 540 330 H730 V395";

/** Moves the travelling packet along its route once, as SVG's animateMotion does. */
const TravelRoute = engineMount("TravelRoute", { args: { path: Schema.String } }, {
  acquire: (circle: SVGCircleElement, { path }) => {
    const motion = circle.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "animateMotion");
    motion.setAttribute("dur", "2.55s");
    motion.setAttribute("fill", "freeze");
    motion.setAttribute("path", path);
    circle.append(motion);
    // A motion element added after the document's timeline started begins at once.
    (motion as SVGAnimationElement).beginElement?.();
    return motion;
  },
  release: (motion) => motion.remove(),
});

const FederationStageMessage = UiSchema.TaggedEnum({
  ClickedWorkload: { index: Schema.Number },
  ClickedEnvelope: { kind: Schema.String },
  ClickedTrace: {},
  CompletedStepWait: { flight: Schema.Number },
});

/** One hop of the traced message takes 850 ms. */
const WaitForStep = Command.make("WaitForStep", { args: { flight: Schema.Number } }, ({ flight }) =>
  Effect.sleep("850 millis").pipe(Effect.as(FederationStageMessage.CompletedStepWait({ flight }))),
);

const FederationStageDef = Html.component({
  name: "FederationStage",
  props: Schema.Struct({ runtime: RuntimeViewSchema, env: EnvSchema }),
  model: Schema.Struct({ selected: Schema.Number, kind: Schema.String, step: Schema.Number, flight: Schema.Number }),
  message: FederationStageMessage,
});

export const FederationStage = FederationStageDef.make({
  init: () => ({ selected: 0, kind: "input", step: -1, flight: 0 }),
  update: {
    ClickedWorkload: ($, { index }) => $.evolve({ selected: index, step: -1 }),
    ClickedEnvelope: ($, { kind }) => $.evolve({ kind, step: -1 }),
    ClickedTrace: ($) => {
      const flight = $.model.flight + 1;
      return $.evolve({ flight, step: 0 }).run(WaitForStep.make({ flight }));
    },
    CompletedStepWait: ($, { flight }) => {
      // A newer trace or another selection has taken over this one.
      if (flight !== $.model.flight || $.model.step < 0 || $.model.step >= 3) return $.model;
      const step = $.model.step + 1;
      const next = $.evolve({ step });
      return step < 3 ? next.run(WaitForStep.make({ flight })) : next;
    },
  },
  view: (h, model) => {
    const { selected, kind, step, flight } = model;
    const item = workloads[selected]!;
    const payloads: Record<string, unknown> = {
      input: item.input,
      observe: { subscribe: item.id, cursor: "latest" },
      event: { type: item.result, resource: item.id },
      artifact: { resource: item.id, mime: item.id === "build" ? "text/plain" : "application/json" },
    };
    const route = selected === 0 || selected === 3 ? rightRoute : leftRoute;
    const workloadButtons = (indices: readonly number[]) =>
      indices.map((i) => {
        const workload = workloads[i]!;
        return h.button
          .key(String(i))
          .attr("aria-pressed", String(selected === i))
          .on("click", FederationStageMessage.ClickedWorkload({ index: i }))
          .children(h.span.children(workload.icon), h.div.children(workload.name, h.small.children(workload.kind)), h.i.children("↗"));
      });
    return h.div.class("federation-page").children(
      h.div.class("section-heading").children(
        h.div.children(h.span.class("eyebrow").children("03 / A FEDERATION OF POSSIBILITIES"), h.h1.children("Your work has", h.br, h.em.children("more than one home."))),
        h.p.children("A shell. An agent. A render. A little fun.", h.br, "Different workloads. One way to reach them."),
      ),
      h.div.class("federation-workbench").children(
        h.div.class("federation-top").children(h.span.children(h.i.class("status-dot"), "THE SHARED FABRIC"), h.span.children("INTERACTIVE ROUTING ILLUSTRATION")),
        h.div.class("federation-map").children(
          h.div.class("federation-ambient").children(LightField(h, { props: fieldProps({ variant: 2, settings, ...h.props.env }) })),
          h.div.class("client-row").children(
            h.div.children(h.span.class("client-icon").children("▣"), "Browser"),
            h.div.children(h.span.class("client-icon").children("⌘"), "Terminal"),
            h.div.children(h.span.class("client-icon").children("▯"), "Phone"),
            h.span.class("client-caption").children("ANY VIEW. ANYWHERE."),
          ),
          h.svg
            .class("federation-wires")
            .attrs({ viewBox: "0 0 1000 540", preserveAspectRatio: "none", "aria-hidden": "true" })
            .children(
              h.path.attr("d", "M185 55 V140 Q185 180 225 180 H775 Q815 180 815 140 V55 M500 55 V230 M500 230 V300 Q500 330 460 330 H270 V395 M500 230 V300 Q500 330 540 330 H730 V395"),
              h.path.class("selected-route", `route-${selected}`).attr("d", route),
              step >= 0 && step < 3 && h.circle.key(`packet-${flight}`).class("travelling-packet").attr("r", "4").onMount(TravelRoute({ path: route })),
            ),
          h.div.class("fabric-hub", step === 1 && "is-receiving").children(
            h.span.children(Wordmark(h)),
            h.small.children("ONE LANGUAGE"),
            h.div.class("fabric-stream-types").children(h.i, "input", h.i, "state", h.i, "events"),
          ),
          h.div.class("host-row").children(
            h.div.class("federated-host", item.host === "studio" && "host-selected").children(
              h.div.class("host-heading").children(h.i.class("host-mark").children("⌘"), h.div.children(h.b.children("studio"), h.small.children("THE LOCAL MACHINE")), h.span.children("01")),
              h.div.class("host-workloads").children(workloadButtons([1, 2])),
            ),
            h.div.class("federated-host", item.host === "render-node" && "host-selected").children(
              h.div.class("host-heading").children(h.i.class("host-mark").children("◈"), h.div.children(h.b.children("render-node"), h.small.children("ANOTHER MACHINE")), h.span.children("02")),
              h.div.class("host-workloads").children(workloadButtons([0, 3])),
            ),
          ),
          h.div.class("map-caption").children("Resources have identities. Messages know where to go."),
        ),
        h.div.class("federation-inspection").children(
          h.div.class("envelope-column").children(
            h.div.class("envelope-tabs").attrs({ role: "group", "aria-label": "Choose message type" }).children(
              envelopeTypes.map((type) =>
                h.button.key(type).attr("aria-pressed", String(kind === type)).on("click", FederationStageMessage.ClickedEnvelope({ kind: type })).children(type),
              ),
            ),
            h.pre.children(
              h.span.class("json-comment").children("// ONE ENVELOPE. DIFFERENT PAYLOADS.\n"),
              JSON.stringify({ from: "browser", to: `${item.host}/${item.id}`, kind, payload: payloads[kind] }, null, 2),
            ),
          ),
          h.div.class("route-explanation").children(
            h.span.class("eyebrow").children(`${item.kind} / ${item.host.toUpperCase()}`),
            h.h2.children(item.name),
            h.p.children(item.note),
            h.button.class("primary-button").on("click", FederationStageMessage.ClickedTrace()).children(step < 0 || step === 3 ? "Follow this message" : "Following the message…", h.span.children("→")),
            h.div.class("route-progress").children(
              ["client", "phux", "host", "workload"].map((name, i) => h.span.key(name).class(step >= i && "reached").children(h.i, name)),
            ),
          ),
        ),
      ),
      h.div.class("federation-coda").children(
        h.h2.children("Work and play.", h.br, h.em.children("On the same pipes.")),
        h.div.children(
          LiveStatus(h, h.props.runtime.state, "The local light instrument is live"),
          h.p.children(
            isBrowserConcept
              ? "This map illustrates federation. The public instrument runs real browser computation; these hosts and workloads are an architectural concept."
              : "This map illustrates federation. The live instrument shows the same idea with an actual native process and independent browser views.",
          ),
        ),
      ),
    );
  },
});
