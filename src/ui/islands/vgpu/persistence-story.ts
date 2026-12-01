/**
 * Concept 01, "Keep the thread": close the view and the process keeps
 * running; pick the thread up again and see what it did meanwhile.
 */
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { elapsed, formNames, liveSettings } from "../../../components/prototype/vgpu/runtime";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { fieldProps, LightField } from "../../vgpu/light-field.ts";
import { labPath } from "../../vgpu/location.ts";
import { EnvSchema, RuntimeViewSchema } from "../../vgpu/schemas.ts";
import { LiveStatus } from "./pipes.ts";

const PersistenceStoryMessage = UiSchema.TaggedEnum({
  ClickedCloseView: {},
  ClickedPickUp: {},
  ClickedViewTab: { view: Schema.String },
  ClickedOpenTerminal: {},
});

const PersistenceStoryEvents = UiSchema.TaggedEnum({ RequestedTerminal: {} });

const PersistenceStoryDef = Html.component({
  name: "PersistenceStory",
  props: Schema.Struct({ runtime: RuntimeViewSchema, env: EnvSchema }),
  model: Schema.Struct({ attached: Schema.Boolean, leftAt: Schema.Number, recovered: Schema.Number, view: Schema.String }),
  message: PersistenceStoryMessage,
  events: PersistenceStoryEvents,
});

export const PersistenceStory = PersistenceStoryDef.make({
  init: () => ({ attached: true, leftAt: 0, recovered: 0, view: "Browser" }),
  update: {
    ClickedCloseView: ($) => $.evolve({ leftAt: $.props.runtime.state.ticks, recovered: 0, attached: false }),
    ClickedPickUp: ($) => $.evolve({ recovered: Math.max(0, $.props.runtime.state.ticks - $.model.leftAt), attached: true }),
    ClickedViewTab: ($, { view }) => $.evolve({ view }),
    ClickedOpenTerminal: ($) => $.emit(PersistenceStoryEvents.RequestedTerminal()),
  },
  view: (h, model) => {
    const { runtime, env } = h.props;
    const { state } = runtime;
    const { attached, leftAt, recovered, view } = model;
    const decision = state.lastIntent?.action !== "no_match" ? state.lastIntent : undefined;
    const unmatched = state.lastIntent?.action === "no_match";
    const tab = attached ? "0" : "-1";
    return h.div.class("persistence-v2").children(
      h.div.class("persistence-heading").children(
        h.div.children(h.span.class("eyebrow").children("01 / CONTINUITY"), h.h1.children("Close the view.", h.br, h.em.children("Keep the thread."))),
        h.p.children("A thought becomes work.", h.br, "A window comes and goes.", h.br, "Your process has somewhere to stay."),
      ),
      h.section.class("continuity-stage", !attached && "view-is-closed").children(
        h.div.class("continuity-art").children(
          LightField(h, { props: fieldProps({ variant: 1, settings: liveSettings(state), detached: !attached, ...env }) }),
        ),
        h.div.class("continuity-process").children(
          h.span.class("process-glyph").children("⌘"),
          h.div.children(
            h.b.children("light-instrument"),
            h.span.children(h.i.class("status-dot"), state.connected ? (isBrowserConcept ? "BROWSER WORKER" : "RUNNING IN PHUX") : "CONNECTION LOST"),
          ),
          h.div.class("process-clock").children(h.b.children(elapsed(state)), h.span.children("PROCESS UPTIME")),
        ),
        h.div.class("continuity-tether").children(h.i, h.span.children("one connection to the work")),
        h.div
          .class("purposeful-window", !attached && "is-closed")
          .attr("aria-hidden", String(!attached))
          .children(
            h.div.class("purposeful-title").children(
              h.div.class("purposeful-tabs").children(
                ["Browser", "Desktop"].map((v) =>
                  h.button
                    .key(v)
                    .attrs({ tabindex: tab, "aria-pressed": String(view === v) })
                    .on("click", PersistenceStoryMessage.ClickedViewTab({ view: v }))
                    .children(v),
                ),
              ),
              h.span.children("studio / light-instrument"),
              h.button
                .class("integrated-close")
                .attrs({ tabindex: tab, "aria-label": "Close this view while keeping the process running" })
                .on("click", PersistenceStoryMessage.ClickedCloseView())
                .children("Close view ", h.b.children("×")),
            ),
            h.div.class("purposeful-output").children(
              h.div.class("intent-line").children(h.span.children("you"), h.p.children(state.lastIntent?.text || "A light instrument. Make it something beautiful.")),
              h.div.class("terminal-response").children(
                h.span.class("response-source").children(decision ? "jev" : "scene"),
                h.div.children(
                  h.p.children(
                    decision
                      ? `Understood. ${formNames[decision.shape] || decision.shape}, ${decision.color}, ${decision.speed}× tempo.`
                      : unmatched
                        ? "No scene action in that request. The current world keeps running."
                        : isBrowserConcept
                          ? "Your light instrument is running in this page’s browser worker."
                          : "Your light instrument is running in a persistent phux session.",
                  ),
                  h.span.children(decision ? "Typed intent delivered through phux." : "The window below is a view of its current state."),
                ),
                h.b.children(unmatched ? "—" : "✓"),
              ),
              h.div.class("work-line").children(
                h.span.class("work-line-rule"),
                h.span.children(isBrowserConcept ? "BROWSER WORKER" : `PROCESS ${state.pid || "—"}`),
                h.span.children(`${state.ticks.toLocaleString()} updates`),
                h.span.class("status-text").children(state.connected ? "still running" : "state unavailable"),
              ),
              recovered > 0
                ? h.div.class("return-receipt").attr("role", "status").children(
                    h.span.children("↙"),
                    h.div.children(h.b.children("Welcome back."), h.p.children(`${recovered} updates while this view was closed. Same process. Same thread.`)),
                  )
                : h.div.class("closing-invitation").children(
                    h.span.children("↖"),
                    h.p.children("Use ", h.b.children("Close view"), " above.", h.br, "Watch the process stay."),
                  ),
            ),
          ),
        !attached &&
          h.div.class("closed-view-card").attr("role", "status").children(
            h.span.class("closed-symbol").children("▱"),
            h.h2.children("The view is closed."),
            h.p.children("The process has made ", h.b.children(String(Math.max(0, state.ticks - leftAt))), " more updates."),
            h.button.class("primary-button").on("click", PersistenceStoryMessage.ClickedPickUp()).children("Pick up the thread ", h.span.children("↙")),
            h.span.class("eyebrow").children("NOTHING TO RESTART."),
          ),
        h.div.class("continuity-stage-foot").children(LiveStatus(h, state, "The process stays on the host"), h.span.children("THE VIEW CAN GO.")),
      ),
      h.div.class("continuity-after").children(
        h.div.children(h.span.class("eyebrow").children("PERSISTENCE, WITHOUT THE CEREMONY"), h.h2.children("Same work.", h.br, h.em.children("Another window."))),
        h.div.children(
          h.p.children("Leave the view. Return to the running process.", h.br, "Or open a second controller and carry on from there."),
          h.div.class("inline-links").children(
            h.button.on("click", PersistenceStoryMessage.ClickedOpenTerminal()).children(isBrowserConcept ? "Inspect the browser workload ↗" : "Read the actual terminal ↗"),
            h.a.attrs({ target: "_blank", rel: "noreferrer", href: `${labPath()}?variant=instrument&controller=phone` }).children("Open a second controller ↗"),
          ),
          h.small.children(
            isBrowserConcept
              ? "Client frames illustrate persistence. This browser workload survives closing its view, while the page stays open."
              : "Client frames are illustrative. Process identity, uptime, input and state are live.",
          ),
        ),
      ),
    );
  },
});
