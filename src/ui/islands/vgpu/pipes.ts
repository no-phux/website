/**
 * The light lab's shared readouts: the runtime's live status, the rail an
 * intent travels (you, Jev, phux, vgpu, every view) and the receipt of the
 * last decision. Plain views of the runtime, called from any concept's view.
 */
import type { Html } from "@effect/ui/html";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import type { RuntimeView } from "../../vgpu/schemas.ts";

type RuntimeState = RuntimeView["state"];

export function LiveStatus<M>(h: Html.H<M>, state: RuntimeState, children = "Native process connected") {
  return h.span
    .class("live-status")
    .children(
      h.i.class(state.connected ? "status-dot" : "status-dot offline"),
      state.connected
        ? isBrowserConcept ? "Browser runtime · concept" : children
        : isBrowserConcept ? "Starting browser runtime…" : "Local runtime offline",
    );
}

const stages = [
  { name: "You", detail: "an intention", icon: "↗" },
  { name: "Jev", detail: "a typed decision", icon: "✳" },
  { name: "phux", detail: "a routed input", icon: "⌘" },
  { name: "vgpu", detail: "a new world", icon: "◈" },
  { name: "Every view", detail: "the same state", icon: "▣" },
];

export function FlowRail<M>(h: Html.H<M>, runtime: RuntimeView) {
  const { pending, state } = runtime;
  if (isBrowserConcept)
    return h.div.class("receipt-idle").children("Concept: browser controls → worker state → live GPU views. Native PHUX and Jev run in the connected lab.");
  // A new decision draws the rail again, so its delivery plays from the start.
  return h.div
    .key(state.lastIntent?.id || "idle")
    .class("flow-rail", pending && "is-thinking", state.lastIntent && state.lastIntent.action !== "no_match" && "has-delivery")
    .attr("aria-label", "Intent flows from a client through Jev and PHUX to the renderer and every view")
    .children(
      stages.map((stage, i) =>
        h.div
          .key(stage.name)
          .class("flow-stop", `flow-stop-${i}`)
          .children(
            h.span.class("flow-icon").children(stage.icon),
            h.div.children(h.b.children(stage.name), h.small.children(pending && i === 1 ? "understanding…" : stage.detail)),
            i < 4 && h.span.class("flow-wire").children(h.i),
          ),
      ),
    );
}

export function IntentReceipt<M>(h: Html.H<M>, runtime: RuntimeView) {
  const decision = runtime.state.lastIntent;
  if (isBrowserConcept) return h.div.class("receipt-idle").children("A shared scene across tabs on this browser. No remote PHUX connection is required.");
  if (!decision) return h.div.class("receipt-idle").children("A sentence becomes a decision. A decision becomes an input. Every view gets the result.");
  if (decision.action === "no_match")
    return h.div.class("receipt-idle").children(`Jev found no scene action in “${decision.text}”. The running scene was left as it was.`);
  return h.details
    .class("intent-receipt")
    .children(
      h.summary.children(
        h.span.class("receipt-check").children("✓"),
        h.span.children(`“${decision.text}”`),
        h.span.class("receipt-time").children(`Jev / ${decision.latencyMs} ms `, h.b.children("Follow the message ↗")),
      ),
      h.div
        .class("receipt-content")
        .children(
          h.div.children(
            h.span.class("eyebrow").children("JEV'S DECISION"),
            h.code.children(JSON.stringify({ shape: decision.shape, color: decision.color, speed: decision.speed }, null, 2)),
          ),
          h.div.children(h.span.class("eyebrow").children("PHUX INPUT"), h.code.children(decision.commands.join("\n"))),
          h.div.children(
            h.span.class("eyebrow").children("THE RECEIPT"),
            h.p.children(
              decision.model,
              h.br,
              `${Math.round(decision.confidence * 100)}% confidence`,
              h.br,
              `From ${decision.source}`,
              h.br,
              h.span.class("mono").children(decision.id.slice(0, 16)),
            ),
          ),
        ),
    );
}
