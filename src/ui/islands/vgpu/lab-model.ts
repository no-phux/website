/** The light lab's Model, messages and Commands, shared by its update (lab.ts) and its views (lab-views.ts). */
import { Command, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { IntentDecisionSchema, IntentSourceSchema, RuntimeStateSchema } from "../../vgpu/schemas.ts";

export const VariantSchema = Schema.Literals(["all", "persistence", "instrument", "machine", "observatory", "combo"]);
export type IntentSource = typeof IntentSourceSchema.Type;

export const VgpuLabMessage = UiSchema.TaggedEnum({
  ReadRuntime: { value: Schema.Unknown, reset: Schema.Boolean },
  FailedRuntimeRead: {},
  ChangedVisibility: { visible: Schema.Boolean },
  ChangedReducedMotion: { reduced: Schema.Boolean },
  ClickedVariant: { variant: VariantSchema },
  PressedArrow: { step: Schema.Number },
  PoppedHistory: { variant: VariantSchema },
  ClickedRuntime: {},
  RequestedTerminal: {},
  RequestedCloseTerminal: {},
  UpdatedDraft: { draft: Schema.String, value: Schema.String },
  SubmittedDraft: { draft: Schema.String, source: IntentSourceSchema },
  ClickedSuggestion: { draft: Schema.String, text: Schema.String, source: IntentSourceSchema },
  SucceededInterpretIntent: { draft: Schema.String, decision: IntentDecisionSchema },
  FailedInterpretIntent: { error: Schema.String },
  ClickedSceneControl: { command: Schema.String },
  SucceededSendSceneCommand: {},
  FailedSendSceneCommand: { error: Schema.String },
});

/** Asks Jev to turn a sentence into a scene decision (`POST /__scene/intent`). */
export class InterpretIntent extends Command.Service<InterpretIntent>()("vgpu/InterpretIntent", {
  args: { draft: Schema.String, text: Schema.String, source: IntentSourceSchema },
  success: VgpuLabMessage,
}) {}

/** Sends one scene command from the browser concept's controls (`POST /__scene/command`). */
export class SendSceneCommand extends Command.Service<SendSceneCommand>()("vgpu/SendSceneCommand", {
  args: { command: Schema.String },
  success: VgpuLabMessage,
}) {}

/** Puts a concept in the address bar and returns to the top of the page. */
export class ShowVariant extends Command.Service<ShowVariant>()("vgpu/ShowVariant", {
  args: { variant: Schema.String },
}) {}


export const VgpuLabDef = Html.component({
  name: "VgpuLab",
  props: Schema.Struct({}),
  model: Schema.Struct({
    variant: VariantSchema,
    controller: Schema.Boolean,
    embedded: Schema.Boolean,
    controls: Schema.Boolean,
    perf: Schema.Boolean,
    canShare: Schema.Boolean,
    terminalOpen: Schema.Boolean,
    runtime: RuntimeStateSchema,
    pending: Schema.Boolean,
    error: Schema.String,
    controlsError: Schema.String,
    drafts: Schema.Record(Schema.String, Schema.String),
    visible: Schema.Boolean,
    reducedMotion: Schema.Boolean,
  }),
  message: VgpuLabMessage,
});
export type Model = typeof VgpuLabDef.model.Type;

export type H = Html.H<typeof VgpuLabMessage.Type>;
