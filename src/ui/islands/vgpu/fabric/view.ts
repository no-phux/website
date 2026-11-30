/** The native fabric's stage: the light, the glass work surface, the fabric, its controls and the intent line. */
import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import type { FabricState } from "../../../../components/prototype/vgpu/fabric";
import { formNames, liveSettings } from "../../../../components/prototype/vgpu/runtime";
import { sceneFrame } from "../../../../components/prototype/vgpu/terminal-frames";
import { isBrowserConcept } from "../../../../components/prototype/vgpu/transport";
import { GhosttySurface, surfaceProps } from "../../../vgpu/ghostty-surface.ts";
import { fieldProps, LightField } from "../../../vgpu/light-field.ts";
import { PerformancePanel } from "../performance-panel.ts";
import { ExploreStage, PollFabric, TiltSurface, TrackViewport } from "./engines.ts";
import { Fabric } from "./fabric-view.ts";
import { box, px } from "./geometry.ts";
import { available, layoutOf, LegacySuperDemoDef, LegacySuperDemoMessage, realSessions, tints, type Model, type Msg } from "./model.ts";

type H = Html.H<Msg>;

export function View(h: H & { readonly props: typeof LegacySuperDemoDef.props.Type; readonly slots: { readonly intent: unknown } }, model: Model) {
  const { runtime, env, controls, perf } = h.props;
  const fabric = model.fabric as FabricState;
  const layout = layoutOf(model);
  const settings = liveSettings(runtime.state);
  const sessionCount = realSessions(fabric).length;
  const live = available(fabric);
  const { attached } = model;
  const pending = model.busy;
  const exploring = !controls;
  return h.section
    .class("vibe-stage", exploring && "exploration-mode", model.engaged && "is-exploring", (runtime.pending || model.pulse) && "signal-moving", !attached && "view-away", sessionCount > 0 && "fabric-active", `tint-${model.tint}`)
    .attrs({ tabindex: "0", "aria-label": isBrowserConcept ? "PHUX concept, live browser compute" : "Live PHUX fabric" })
    .style({ "--glass-frost": `${model.frost}px`, "--glass-ink": `${model.ink}%`, height: px(layout.height) })
    .onMount(
      ExploreStage({
        enabled: exploring,
        visible: env.visible,
        sessions: fabric.sessions.map(({ id, hostId, kind, paused, parentSessionId }) => ({ id, hostId, kind, paused, parentSessionId })),
        places: Object.fromEntries(layout.places),
      }).pipe(
        Mount.map((event) =>
          "engaged" in event ? LegacySuperDemoMessage.EngagedStage()
          : "unfold" in event ? LegacySuperDemoMessage.RestedOnSession({ id: event.unfold })
          : "branch" in event ? LegacySuperDemoMessage.DwelledOnSession({ id: event.branch, right: event.right })
          : "next" in event ? LegacySuperDemoMessage.PressedNextSession()
          : "left" in event ? LegacySuperDemoMessage.LeftStage()
          : LegacySuperDemoMessage.ReturnedToPage()),
      ),
    )
    .children(
      h.div.class("vibe-universe").children(LightField(h, { props: fieldProps({ variant: 1, settings, ambient: true, pointer: "stage", ...env }) })),
      h.div.class("vibe-shade").onMount(TrackViewport({}).pipe(Mount.map((size) => LegacySuperDemoMessage.MeasuredViewport({ size })))),
      h.div
        .class("fabric-world", layout.stacked ? "fabric-stacked" : "fabric-wide")
        .attrs({ "data-arranging": model.arranging ?? undefined, "data-routing": model.routingSettles ? "settling" : undefined })
        .onMount(
          PollFabric({ visible: env.visible, generation: model.generation, after: model.after, revision: model.revision }).pipe(
            Mount.map((event) => ("failed" in event ? LegacySuperDemoMessage.FailedFabricRead({ generation: event.generation }) : LegacySuperDemoMessage.ReadFabric({ generation: event.generation, read: event.read }))),
          ),
        )
        .children(
          ...Fabric(h, model, layout, controls, env),
          h.div
            .class("work-surface", !attached && "surface-away")
            .style(box(layout.surface))
            .attr("inert", attached ? undefined : "")
            .onMount(TiltSurface({}))
            .children(
              h.div.class("surface-light-edge"),
              h.div.class("surface-heading").children(
                h.span.children(h.i.class(runtime.state.connected ? "status-dot" : "status-dot offline"), "studio ", h.small.children("/ light")),
                h.div.children(
                  h.button.class("surface-material").attrs({ "aria-label": "Adjust glass material", "aria-expanded": String(model.material), title: "Glass material" }).on("click", LegacySuperDemoMessage.ClickedMaterial()).children("◐"),
                  h.button.class("surface-close hover-control").attr("aria-label", "Close workspace view").on("click", LegacySuperDemoMessage.ClickedCloseSurface()).children("×"),
                ),
              ),
              h.div.class("surface-output").children(LightField(h, { key: "surface", props: fieldProps({ variant: 1, settings, active: attached, pointer: "stage", ...env }) })),
              model.engaged &&
                GhosttySurface(h, { key: "surface-program", props: surfaceProps({ className: "surface-program", vt: sceneFrame(runtime.state), label: "Optical scene live terminal output", fontSize: 10, active: attached, visible: env.visible }) }),
              h.div.class("surface-message").children(h.span.class("surface-message-glyph").children("↗"), h.p.children(runtime.state.lastIntent?.text || "Your scene is running.")),
              h.div.class("surface-footer").children(
                h.button.attrs({ "aria-label": isBrowserConcept ? "Inspect browser runtime" : "Open the native terminal", title: isBrowserConcept ? "Inspect browser runtime" : "Native terminal" }).on("click", LegacySuperDemoMessage.ClickedOpenTerminal()).children("⌘"),
                h.span.children(formNames[runtime.state.shape] ?? "", h.i, runtime.state.color, h.i, `${runtime.state.speed}×`),
                h.button.class("surface-branch").attrs({ "aria-label": "Branch another workload", title: "Branch a session" }).disabled(pending || !live).on("click", LegacySuperDemoMessage.ClickedAddSession({ hostId: "studio", parentSessionId: null })).children("＋"),
              ),
            ),
          !attached && h.button.class("vibe-return").attr("aria-label", "Reopen workspace view").on("click", LegacySuperDemoMessage.ClickedReopenSurface()).children(h.span.children("▣"), h.i.children("↙")),
        ),
      controls &&
        h.div.class("fabric-actions").style(layout.stacked ? { top: px(layout.surface.y + layout.surface.h + 10) } : {}).children(
          h.button.class(!sessionCount && "activate-fabric").disabled(pending || !live).on("click", LegacySuperDemoMessage.ClickedActivate()).children(
            pending ? "Starting…" : !live ? "Connecting…" : !sessionCount ? "Activate fabric" : "＋ Session",
            h.span.children("↗"),
          ),
          h.button.disabled(pending || !live).on("click", LegacySuperDemoMessage.ClickedAddHost({ hostId: null })).children("＋ Host"),
        ),
      model.material &&
        h.aside.class("glass-controls").attr("aria-label", "Glass material controls").children(
          h.header.children("Glass", h.button.attr("aria-label", "Close material controls").on("click", LegacySuperDemoMessage.ClickedCloseMaterial()).children("×")),
          h.label.children("Frost ", h.input.attrs({ type: "range", min: "0", max: "20", "aria-label": "Glass frost" }).value(String(model.frost)).on("input", ({ value }) => LegacySuperDemoMessage.ChangedFrost({ value: Number(value) })), h.output.children(String(model.frost))),
          h.label.children("Ink ", h.input.attrs({ type: "range", min: "0", max: "80", "aria-label": "Glass background opacity" }).value(String(model.ink)).on("input", ({ value }) => LegacySuperDemoMessage.ChangedInk({ value: Number(value) })), h.output.children(String(model.ink))),
          h.div.class("glass-tints").children(
            tints.map(([tint, name]) =>
              h.button.key(tint).class(`tint-${tint}`).attrs({ "aria-label": `${name} glass tint`, "aria-pressed": String(model.tint === tint), title: name }).on("click", LegacySuperDemoMessage.ClickedTint({ tint })),
            ),
          ),
        ),
      !isBrowserConcept &&
        h.div.class("vibe-input-wrap").id("combo-intent").children(
          // The slot is the lab's own markup; its messages and services are the lab's.
          h.slots.intent as never,
          (runtime.error || model.error) && h.p.class("vibe-error").attr("role", "alert").children(model.error || runtime.error),
        ),
      isBrowserConcept && model.error && h.p.class("vibe-error").attr("role", "alert").children(model.error),
      h.div.class("exploration-aura").attr("aria-hidden", "true"),
      h.div.class("exploration-port").attr("aria-hidden", "true").children(h.i, h.i, h.i),
      h.span.class("exploration-hint").attr("aria-hidden", "true").children("Move through it"),
      h.span.class("fabric-local-note", isBrowserConcept && "public-runtime-note").children(
        h.i.class(runtime.state.connected ? "status-dot" : "status-dot offline"),
        isBrowserConcept ? "concept · browser compute" : "native processes · local hosts",
      ),
      perf && PerformancePanel(h, {}),
    );
}

