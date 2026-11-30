/**
 * Concept 05 against the native preview (/prototype/vgpu, `bun run
 * preview:vgpu`): a live local fabric of native sessions on independent host
 * processes, wired to a glass work surface over the light.
 *
 * The fabric's state (hosts, sessions, the views on screen and the ones still
 * leaving) lives in this component's Model; its poll, the viewport it lays out
 * in, pointer exploration, dragging a view to another slot and the wires'
 * sleep are engines on the elements they belong to. Exploration (move through
 * the stage to unfold a session, dwell to branch one) reports what the
 * pointer did; `update` decides what that means for the fabric.
 */
import { Effect } from "effect";
import {
  actOnFabric, emptyFabric, emptyPresence, expirePresence, fabricRequests, fabricUnreachable, family, ingestFabric, revealFamily,
  type FabricHost, type FabricRead, type FabricRequest, type FabricSession, type FabricState, type Presence,
} from "../../../components/prototype/vgpu/fabric";
import {
  act, activateIfIdle, ActOnFabric, layoutOf, LegacySuperDemoDef, LegacySuperDemoEvents, LegacySuperDemoMessage, pulseOn, realSessions, reorder, settle, shown,
  WaitBeforeActivation, WaitForArrange, type AfterAct, type Model, type Step,
} from "./fabric/model.ts";
import { View } from "./fabric/view.ts";

/** The fabric's browser service, for the lab's island entry. */
export const legacySuperDemoLayer = ActOnFabric.toLayer(({ requests, after }) =>
  Effect.tryPromise(() => actOnFabric(requests as FabricRequest[])).pipe(
    Effect.match({
      onSuccess: (read) => LegacySuperDemoMessage.SucceededFabricAct({ read, after }),
      onFailure: ({ cause }) => LegacySuperDemoMessage.FailedFabricAct({ error: cause instanceof Error ? cause.message : "Native process unavailable", after }),
    }),
  ),
);

export const LegacySuperDemo = LegacySuperDemoDef.make({
  init: () => ({
    fabric: emptyFabric, generation: 0, after: 0, revision: "", busy: false, error: "",
    layoutHosts: emptyPresence<FabricHost>(), layoutSessions: emptyPresence<FabricSession>(), hosts: emptyPresence<FabricHost>(), sessions: emptyPresence<FabricSession>(),
    size: { w: typeof window === "undefined" ? 1280 : document.documentElement.clientWidth, h: typeof window === "undefined" ? 800 : window.innerHeight },
    order: {}, epoch: 0, routing: 0, routingSettles: false,
    revealed: [], engaged: false, activating: false, waitingParent: null, waitingHost: null, lastPulse: 0, lastBranch: 0,
    attached: true, pulse: "", material: false, frost: 7, ink: 24, tint: "ice",
    hidden: [], selected: null, selectedHost: null, detail: null, dragging: null, snapTarget: null, arranging: null, arrangeSerial: 0,
  }),
  update: ($, msg) => {
    const controls = $.props.controls;
    const model = $.model;
    const finish = (step: Step | undefined) => {
      if (!step) return model;
      const settled = settle(model, step.model, controls);
      const activated = activateIfIdle({ model: settled.model, commands: [...step.commands, ...settled.commands] }, controls, $.props.env.visible);
      let out = $.set(activated.model);
      // The step type is fixed by its first Command; each of these returns this component's messages.
      for (const command of activated.commands) out = out.run(command as never);
      return out;
    };
    const plain = (next: Model) => finish({ model: next, commands: [] });
    const fabricAct = (requests: readonly FabricRequest[], after: typeof AfterAct.Type = "none") => finish(act(model, requests, after));
    /** Shows a session and, unless one went out lately, pulses it. */
    const unfold = (base: Model, id: string) => {
      const session = base.fabric.sessions.find((s) => s.id === id);
      if (!session) return base === model ? model : plain(base);
      const next = show(base, id);
      const now = performance.now();
      if (base.busy || session.paused || now - base.lastPulse < 2200) return plain(next);
      return finish(act({ ...next, lastPulse: now }, fabricRequests.command(id, "pulse"), "none"));
    };
    const show = (next: Model, id: string) => (next.revealed.includes(id) ? next : { ...next, revealed: revealFamily(next.revealed, id, next.fabric.sessions as FabricSession[]) });
    switch (msg._tag) {
      case "ReadFabric": {
        if (msg.generation !== model.generation) return model;
        if (msg.read === null) return model;
        const read = msg.read as FabricRead;
        let next: Model = { ...model, fabric: ingestFabric(model.fabric as FabricState, read) as Model["fabric"], revision: read.revision || "", after: read.eventCursor || 0 };
        // A requested branch or host shows its new session as soon as it exists.
        const sessions = realSessions(next.fabric);
        const child = next.waitingParent ? sessions.find((s) => s.parentSessionId === next.waitingParent) : undefined;
        if (child) next = { ...show(next, child.id), waitingParent: null };
        const arrival = next.waitingHost ? sessions.find((s) => !next.waitingHost!.includes(s.id)) : undefined;
        if (arrival) next = { ...show(next, arrival.id), waitingHost: null };
        return plain(next);
      }
      case "FailedFabricRead":
        if (msg.generation !== model.generation) return model;
        return plain({ ...model, revision: "", fabric: fabricUnreachable(model.fabric as FabricState) as Model["fabric"] });
      case "MeasuredViewport": return plain({ ...model, size: msg.size });
      case "ExpiredPresence": {
        const current = msg.scope.startsWith("layout")
          ? (msg.scope === "layoutHosts" ? model.fabric.hosts : model.fabric.sessions)
          : (msg.scope === "hosts" ? shown(model, controls).activeHosts : shown(model, controls).activeSessions);
        return plain({ ...model, [msg.scope]: expirePresence(model[msg.scope] as unknown as Presence<{ id: string }>, msg.id, [...current]) });
      }
      case "SucceededFabricAct": {
        let next: Model = { ...model, busy: false, generation: model.generation + 1, activating: msg.after === "activate" ? false : model.activating };
        if (msg.read) {
          const read = msg.read as FabricRead;
          next = { ...next, fabric: ingestFabric(next.fabric as FabricState, read) as Model["fabric"], revision: read.revision || "", after: read.eventCursor || 0 };
        }
        if (msg.after === "closeInspector") next = { ...next, selected: null, detail: null };
        if (msg.after === "closeHostInspector") next = { ...next, selectedHost: null };
        return plain(next);
      }
      case "FailedFabricAct": {
        const next: Model = { ...model, busy: false, error: msg.error };
        if (msg.after !== "activate") return plain(next);
        // Activation tries again two seconds later, while the page is visible.
        return finish({ model: next, commands: [WaitBeforeActivation.make({})] });
      }
      case "CompletedActivationWait": return plain({ ...model, activating: false });
      case "StartedPulse": return $.evolve({ pulse: msg.intent });
      case "CompletedPulseWait": return msg.intent === model.pulse ? $.evolve({ pulse: "" }) : model;
      case "CompletedArrangeWait": return msg.serial === model.arrangeSerial && model.arranging === "settling" ? $.evolve({ arranging: null }) : model;
      case "CompletedRoutingWait": return msg.serial === model.routing ? $.evolve({ routingSettles: false }) : model;
      case "EngagedStage": return model.engaged ? model : $.evolve({ engaged: true });
      case "RestedOnSession": return unfold(model, msg.id);
      case "DwelledOnSession": {
        const all = model.fabric.sessions as FabricSession[];
        const session = all.find((s) => s.id === msg.id);
        if (!session || model.busy || performance.now() - model.lastBranch < 3500) return model;
        const child = all.find((s) => s.parentSessionId === session.id);
        if (child) return plain(show(model, child.id));
        if (all.length >= 7 || family(session.id, all).length >= 4) return model;
        const lastBranch = performance.now();
        if ((model.fabric.hosts.length === 1 || session.kind === "render") && model.fabric.hosts.length < 3 && msg.right)
          return finish(act({ ...model, lastBranch, waitingHost: all.map((s) => s.id) }, fabricRequests.addHost(model.fabric as FabricState, session.hostId), "none"));
        return finish(act({ ...model, lastBranch, waitingParent: session.id }, fabricRequests.addSession(model.fabric as FabricState, session.hostId, session.id), "none"));
      }
      case "PressedNextSession": {
        const next = model.fabric.sessions.find((s) => s.id !== "scene" && !model.revealed.includes(s.id));
        return next ? unfold({ ...model, engaged: true }, next.id) : model;
      }
      case "LeftStage": return plain({ ...model, revealed: [], engaged: false });
      // Back from a hidden page, an idle stage may start its sessions now.
      case "ReturnedToPage": return plain(model);
      case "ClickedMaterial": return $.evolve({ material: (open) => !open });
      case "ClickedCloseMaterial": return $.evolve({ material: false });
      case "ChangedFrost": return $.evolve({ frost: msg.value });
      case "ChangedInk": return $.evolve({ ink: msg.value });
      case "ClickedTint": return $.evolve({ tint: msg.tint });
      case "ClickedCloseSurface": return plain({ ...model, attached: false });
      case "ClickedReopenSurface": return plain({ ...model, attached: true });
      case "ClickedOpenTerminal": return $.emit(LegacySuperDemoEvents.RequestedTerminal());
      case "ClickedAddSession": return fabricAct(fabricRequests.addSession(model.fabric as FabricState, msg.hostId, msg.parentSessionId ?? undefined));
      case "ClickedAddHost": return fabricAct(fabricRequests.addHost(model.fabric as FabricState, msg.hostId ?? undefined));
      case "ClickedActivate": return fabricAct(realSessions(model.fabric).length ? fabricRequests.addSession(model.fabric as FabricState) : fabricRequests.activate());
      case "ClickedSessionCommand": return fabricAct(fabricRequests.command(msg.sessionId, msg.action));
      case "ClickedStopSession": return fabricAct(fabricRequests.removeSession(msg.sessionId), "closeInspector");
      case "ClickedStopHost": return fabricAct(fabricRequests.removeHost(msg.hostId), "closeHostInspector");
      case "ClickedHideView": return plain({ ...model, hidden: [...model.hidden.filter((id) => id !== msg.id), msg.id] });
      case "ClickedRestoreView": return plain({ ...model, hidden: model.hidden.filter((id) => id !== msg.id) });
      case "ClickedInspectSession": return $.evolve({ selected: msg.id, detail: null });
      case "ClickedInspectHost": return $.evolve({ selectedHost: msg.id });
      case "ClickedCloseInspector": return $.evolve({ selected: null, detail: null });
      case "ClickedCloseHostInspector": return $.evolve({ selectedHost: null });
      case "ReadSessionDetail": return msg.session.id === model.selected ? $.evolve({ detail: msg.session }) : model;
      case "StartedDrag": return $.evolve({ dragging: msg.id, snapTarget: msg.id, arranging: "dragging" });
      case "MovedDrag": return $.evolve({ snapTarget: msg.target });
      case "FinishedDrag": {
        const cleared = { ...model, dragging: null, snapTarget: null };
        if (msg.cancelled || msg.id === msg.target) return $.set({ ...cleared, arranging: null });
        const serial = model.arrangeSerial + 1;
        return finish({ model: reorder({ ...cleared, arranging: "settling", arrangeSerial: serial }, msg.id, msg.target), commands: [WaitForArrange.make({ serial })] });
      }
      case "PressedReorderKey": {
        const direction = ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[msg.key];
        if (!direction) return model;
        const layout = layoutOf(model);
        const members = [...layout.members.values()].find((ids) => ids.includes(msg.id)) || [];
        const target = members[members.indexOf(msg.id) + direction];
        return target ? plain(reorder(model, msg.id, target)) : model;
      }
    }
  },
  subscriptions: ({ props }) => [
    // A new intent sends a signal across the stage for 1.8 s.
    props.runtime.state.lastIntent && props.runtime.state.lastIntent.action !== "no_match" &&
      pulseOn(props.runtime.state.lastIntent.id),
  ],
  view: (h, model) => View(h, model),
});

