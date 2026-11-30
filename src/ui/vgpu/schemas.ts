/**
 * Schemas for the light lab's shared data, matching the plain types in
 * src/components/prototype/vgpu (runtime.ts and fabric.ts), so components can
 * hold and pass them as Model and props.
 */
import { Schema } from "effect";

export const IntentSourceSchema = Schema.Literals(["browser", "phone", "terminal"]);

export const IntentDecisionSchema = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  shape: Schema.String,
  color: Schema.String,
  speed: Schema.Number,
  confidence: Schema.Number,
  model: Schema.String,
  latencyMs: Schema.Number,
  commands: Schema.Array(Schema.String),
  source: IntentSourceSchema,
  action: Schema.optional(Schema.String),
});

export const TraceEventSchema = Schema.Struct({
  id: Schema.String,
  sequence: Schema.optional(Schema.Number),
  messageId: Schema.String,
  at: Schema.Number,
  from: Schema.String,
  to: Schema.String,
  type: Schema.String,
  status: Schema.String,
  payload: Schema.Unknown,
});

export const RuntimeStateSchema = Schema.Struct({
  engine: Schema.optional(Schema.Literals(["browser", "native"])),
  workerId: Schema.optional(Schema.String),
  connected: Schema.Boolean,
  ticks: Schema.Number,
  speed: Schema.Number,
  amplitude: Schema.Number,
  shape: Schema.String,
  color: Schema.String,
  paused: Schema.Boolean,
  burst: Schema.Number,
  startedAt: Schema.Number,
  lastCommand: Schema.String,
  pid: Schema.Number,
  sceneTime: Schema.optional(Schema.Number),
  serverTime: Schema.optional(Schema.Number),
  jevAvailable: Schema.Boolean,
  lastIntent: Schema.optional(IntentDecisionSchema),
  events: Schema.Array(TraceEventSchema),
});

/** What every view of the runtime reads: its state, whether an intent is on its way, and the last intent error. */
export const RuntimeViewSchema = Schema.Struct({
  state: RuntimeStateSchema,
  pending: Schema.Boolean,
  error: Schema.String,
});
export type RuntimeView = typeof RuntimeViewSchema.Type;

/** The page around a view: reduced motion and whether the page is visible. */
export const EnvSchema = Schema.Struct({ reducedMotion: Schema.Boolean, visible: Schema.Boolean });
export type Env = typeof EnvSchema.Type;

export const FabricHostSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  pid: Schema.optional(Schema.Number),
  workerId: Schema.optional(Schema.String),
  engine: Schema.optional(Schema.Literals(["browser", "native"])),
  logical: Schema.optional(Schema.Boolean),
  local: Schema.Boolean,
  status: Schema.optional(Schema.String),
  parentHostId: Schema.optional(Schema.NullOr(Schema.String)),
});

export const FabricSessionSchema = Schema.Struct({
  id: Schema.String,
  hostId: Schema.String,
  name: Schema.String,
  kind: Schema.String,
  pid: Schema.optional(Schema.Number),
  workerId: Schema.optional(Schema.String),
  engine: Schema.optional(Schema.Literals(["browser", "native"])),
  ticks: Schema.Number,
  paused: Schema.Boolean,
  connected: Schema.Boolean,
  metrics: Schema.Record(Schema.String, Schema.Unknown),
  lastCommand: Schema.optional(Schema.String),
  recentlines: Schema.optional(Schema.Array(Schema.String)),
  parentSessionId: Schema.optional(Schema.NullOr(Schema.String)),
});
