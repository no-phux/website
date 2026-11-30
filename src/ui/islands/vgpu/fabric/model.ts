/**
 * The native fabric's Model, messages and Commands, and the derivations its
 * update and view share: what is laid out, what is shown, and how a change
 * settles (presence, drag and routing).
 */
import { Command, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema, Stream } from "effect";
import {
  advancePresence, fabricRequests,
  type FabricHost, type FabricRequest, type FabricSession, type FabricState, type Presence,
} from "../../../../components/prototype/vgpu/fabric";
import { createFabricLayout, fabricGeometryMoved, swapFabricOrder, type FabricLayout } from "../../../../components/prototype/vgpu/fabric-layout";
import { EnvSchema, FabricHostSchema, FabricSessionSchema, RuntimeViewSchema } from "../../../vgpu/schemas.ts";

export const SizeSchema = Schema.Struct({ w: Schema.Number, h: Schema.Number });
const presenceOf = <S extends Schema.Top>(item: S) => Schema.Struct({ painted: Schema.Array(item), departing: Schema.Array(item) });
export const PresenceScope = Schema.Literals(["layoutHosts", "layoutSessions", "hosts", "sessions"]);
export type PresenceScope = typeof PresenceScope.Type;
export const AfterAct = Schema.Literals(["none", "closeInspector", "closeHostInspector", "activate"]);

export const LegacySuperDemoMessage = UiSchema.TaggedEnum({
  ReadFabric: { generation: Schema.Number, read: Schema.NullOr(Schema.Unknown) },
  FailedFabricRead: { generation: Schema.Number },
  MeasuredViewport: { size: SizeSchema },
  ExpiredPresence: { scope: PresenceScope, id: Schema.String },
  SucceededFabricAct: { read: Schema.NullOr(Schema.Unknown), after: AfterAct },
  FailedFabricAct: { error: Schema.String, after: AfterAct },
  CompletedActivationWait: {},
  StartedPulse: { intent: Schema.String },
  CompletedPulseWait: { intent: Schema.String },
  CompletedArrangeWait: { serial: Schema.Number },
  CompletedRoutingWait: { serial: Schema.Number },
  // Exploration
  EngagedStage: {},
  RestedOnSession: { id: Schema.String },
  DwelledOnSession: { id: Schema.String, right: Schema.Boolean },
  PressedNextSession: {},
  LeftStage: {},
  ReturnedToPage: {},
  // Surface
  ClickedMaterial: {},
  ClickedCloseMaterial: {},
  ChangedFrost: { value: Schema.Number },
  ChangedInk: { value: Schema.Number },
  ClickedTint: { tint: Schema.String },
  ClickedCloseSurface: {},
  ClickedReopenSurface: {},
  ClickedOpenTerminal: {},
  ClickedAddSession: { hostId: Schema.String, parentSessionId: Schema.NullOr(Schema.String) },
  ClickedAddHost: { hostId: Schema.NullOr(Schema.String) },
  ClickedActivate: {},
  // Fabric views
  ClickedSessionCommand: { sessionId: Schema.String, action: Schema.String },
  ClickedStopSession: { sessionId: Schema.String },
  ClickedStopHost: { hostId: Schema.String },
  ClickedHideView: { id: Schema.String },
  ClickedRestoreView: { id: Schema.String },
  ClickedInspectSession: { id: Schema.String },
  ClickedInspectHost: { id: Schema.String },
  ClickedCloseInspector: {},
  ClickedCloseHostInspector: {},
  ReadSessionDetail: { session: FabricSessionSchema },
  StartedDrag: { id: Schema.String },
  MovedDrag: { target: Schema.String },
  FinishedDrag: { id: Schema.String, target: Schema.String, cancelled: Schema.Boolean },
  PressedReorderKey: { id: Schema.String, key: Schema.String },
});
export type Msg = typeof LegacySuperDemoMessage.Type;

/** Changes the fabric, then reads it whole (`/__scene/fabric/*`). */
export class ActOnFabric extends Command.Service<ActOnFabric>()("vgpu/ActOnFabric", {
  args: { requests: Schema.Array(Schema.Struct({ path: Schema.String, body: Schema.Unknown, method: Schema.optional(Schema.String) })), after: AfterAct },
  success: LegacySuperDemoMessage,
}) {}

export const WaitForPresence = Command.make("WaitForPresence", { args: { scope: PresenceScope, id: Schema.String } }, ({ scope, id }) =>
  Effect.sleep("1050 millis").pipe(Effect.as(LegacySuperDemoMessage.ExpiredPresence({ scope, id }))));
export const WaitBeforeActivation = Command.make("WaitBeforeActivation", { args: {} }, () =>
  Effect.sleep("2000 millis").pipe(Effect.as(LegacySuperDemoMessage.CompletedActivationWait())));
export const WaitForArrange = Command.make("WaitForArrange", { args: { serial: Schema.Number } }, ({ serial }) =>
  Effect.sleep("450 millis").pipe(Effect.as(LegacySuperDemoMessage.CompletedArrangeWait({ serial }))));
export const WaitForRouting = Command.make("WaitForRouting", { args: { serial: Schema.Number } }, ({ serial }) =>
  Effect.sleep("450 millis").pipe(Effect.as(LegacySuperDemoMessage.CompletedRoutingWait({ serial }))));

/** The signal of one intent: on at once, off 1.8 s later. */
export const pulseOn = (intent: string) =>
  Subscription.make("SignalIntent", intent, (id) =>
    Stream.make(LegacySuperDemoMessage.StartedPulse({ intent: id })).pipe(
      Stream.concat(Stream.fromEffect(Effect.sleep("1800 millis").pipe(Effect.as(LegacySuperDemoMessage.CompletedPulseWait({ intent: id }))))),
    ));

export const LegacySuperDemoEvents = UiSchema.TaggedEnum({ RequestedTerminal: {} });

export const LegacySuperDemoDef = Html.component({
  name: "LegacySuperDemo",
  props: Schema.Struct({ runtime: RuntimeViewSchema, env: EnvSchema, controls: Schema.Boolean, perf: Schema.Boolean }),
  model: Schema.Struct({
    fabric: Schema.Struct({ hosts: Schema.Array(FabricHostSchema), sessions: Schema.Array(FabricSessionSchema) }),
    generation: Schema.Number,
    after: Schema.Number,
    revision: Schema.String,
    busy: Schema.Boolean,
    error: Schema.String,
    layoutHosts: presenceOf(FabricHostSchema),
    layoutSessions: presenceOf(FabricSessionSchema),
    hosts: presenceOf(FabricHostSchema),
    sessions: presenceOf(FabricSessionSchema),
    size: SizeSchema,
    order: Schema.Record(Schema.String, Schema.Array(Schema.String)),
    epoch: Schema.Number,
    routing: Schema.Number,
    routingSettles: Schema.Boolean,
    // Exploration
    revealed: Schema.Array(Schema.String),
    engaged: Schema.Boolean,
    activating: Schema.Boolean,
    waitingParent: Schema.NullOr(Schema.String),
    waitingHost: Schema.NullOr(Schema.Array(Schema.String)),
    lastPulse: Schema.Number,
    lastBranch: Schema.Number,
    // Surface
    attached: Schema.Boolean,
    pulse: Schema.String,
    material: Schema.Boolean,
    frost: Schema.Number,
    ink: Schema.Number,
    tint: Schema.String,
    // Views
    hidden: Schema.Array(Schema.String),
    selected: Schema.NullOr(Schema.String),
    selectedHost: Schema.NullOr(Schema.String),
    detail: Schema.NullOr(FabricSessionSchema),
    dragging: Schema.NullOr(Schema.String),
    snapTarget: Schema.NullOr(Schema.String),
    arranging: Schema.NullOr(Schema.Literals(["dragging", "settling"])),
    arrangeSerial: Schema.Number,
  }),
  message: LegacySuperDemoMessage,
  events: LegacySuperDemoEvents,
  slots: ["intent"],
});
export type Model = typeof LegacySuperDemoDef.model.Type;

export const tints = [["ice", "Ice"], ["smoke", "Smoke"], ["warm", "Warm"]] as const;

// ---------------------------------------------------------------------------
// Derivations

export const realSessions = (fabric: FabricState) => fabric.sessions.filter((s) => s.id !== "scene");
export const available = (fabric: FabricState) => fabric.hosts.some((h) => h.status === "active");

export function layoutOf(model: Model): FabricLayout {
  return createFabricLayout(
    model.layoutHosts.painted as FabricHost[],
    model.layoutSessions.painted as FabricSession[],
    model.size,
    model.order as Record<string, string[]>,
  );
}

/** The sessions a visitor has unfolded (all of them with `?controls`), and the hosts they need. */
export function shown(model: Model, controls: boolean) {
  const all = realSessions(model.fabric);
  const activeSessions = all.filter((s) => controls || model.revealed.includes(s.id));
  const wanted = new Set(["studio", ...activeSessions.map((s) => s.hostId)]);
  for (const host of model.fabric.hosts) {
    let parent: FabricHost = host;
    if (!wanted.has(host.id)) continue;
    while (parent.parentHostId) {
      wanted.add(parent.parentHostId);
      const ancestor = model.fabric.hosts.find((h) => h.id === parent.parentHostId);
      if (!ancestor) break;
      parent = ancestor;
    }
  }
  return { activeSessions, activeHosts: model.fabric.hosts.filter((h) => wanted.has(h.id)) };
}

export type Step = {
  model: Model;
  commands: Array<
    | ReturnType<typeof WaitForPresence.make>
    | ReturnType<typeof WaitForRouting.make>
    | ReturnType<typeof WaitForArrange.make>
    | ReturnType<typeof ActOnFabric.make>
    | ReturnType<typeof WaitBeforeActivation.make>
  >;
};

/**
 * After any change to the fabric, the viewport or the views shown: advance
 * every presence (scheduling departures), cancel a drag whose geometry moved,
 * and let moved wires settle before traffic resumes.
 */
export function settle(previous: Model, next: Model, controls: boolean): Step {
  const commands: Step["commands"] = [];
  const advance = <K extends PresenceScope>(scope: K, current: readonly { id: string }[]) => {
    const { presence, left } = advancePresence(next[scope] as unknown as Presence<{ id: string }>, [...current]);
    for (const id of left) commands.push(WaitForPresence.make({ scope, id }));
    return presence as unknown as Model[K];
  };
  const { activeSessions, activeHosts } = shown(next, controls);
  let model: Model = {
    ...next,
    layoutHosts: advance("layoutHosts", next.fabric.hosts),
    layoutSessions: advance("layoutSessions", next.fabric.sessions),
    hosts: advance("hosts", activeHosts),
    sessions: advance("sessions", activeSessions),
  };
  // A selection whose session or host is gone closes.
  if (model.selected && !model.fabric.sessions.some((s) => s.id === model.selected)) model = { ...model, selected: null, detail: null };
  if (model.selectedHost && !model.fabric.hosts.some((h) => h.id === model.selectedHost)) model = { ...model, selectedHost: null };
  // A dragged view that leaves the screen ends its drag.
  if (model.dragging && (!activeSessions.some((s) => s.id === model.dragging) || model.hidden.includes(model.dragging)))
    model = { ...model, dragging: null, snapTarget: null, arranging: null };
  if (fabricGeometryMoved(layoutOf(previous), layoutOf(model))) {
    const routing = model.routing + 1;
    model = { ...model, epoch: model.epoch + 1, routing, routingSettles: true, dragging: null, snapTarget: null, arranging: model.arranging === "dragging" ? null : model.arranging };
    commands.push(WaitForRouting.make({ serial: routing }));
  }
  return { model, commands };
}

/** Swaps two views of one host's group; order for hosts no longer laid out is dropped. */
export function reorder(model: Model, from: string, to: string): Model {
  const layout = layoutOf(model);
  const change = swapFabricOrder(layout, from, to);
  if (!change) return model;
  return { ...model, order: { ...Object.fromEntries(Object.entries(model.order).filter(([host]) => layout.groups.has(host))), [change.hostId]: change.ids } };
}

export function act(model: Model, requests: readonly FabricRequest[], after: typeof AfterAct.Type): Step | undefined {
  if (model.busy) return undefined;
  return { model: { ...model, busy: true, error: "", generation: model.generation + 1 }, commands: [ActOnFabric.make({ requests, after })] };
}

/** An untouched stage with a live host and no sessions starts its own (once at a time, again 2 s after a failure). */
export function activateIfIdle(step: Step, controls: boolean, visible: boolean): Step {
  const { model } = step;
  if (controls || !available(model.fabric) || realSessions(model.fabric).length || !visible || model.activating || model.busy) return step;
  const acting = act({ ...model, activating: true }, fabricRequests.activate(), "activate");
  return acting ? { model: acting.model, commands: [...step.commands, ...acting.commands] } : step;
}

