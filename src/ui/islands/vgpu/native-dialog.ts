/**
 * The runtime dialog behind the lab's "Runtime" / "Native terminal" button:
 * the running workload's own screen, read every half second while open, and a
 * line to send it a command. Closing the view leaves the process running.
 */
import { Command, Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { postScene } from "../../../components/prototype/vgpu/runtime";
import { snapshotFrame } from "../../../components/prototype/vgpu/terminal-frames";
import { isBrowserConcept } from "../../../components/prototype/vgpu/transport";
import { GhosttySurface, surfaceProps } from "../../vgpu/ghostty-surface.ts";
import { ReadNativeScreen } from "../../vgpu/lab-engines.ts";
import { EnvSchema, RuntimeViewSchema } from "../../vgpu/schemas.ts";
import { LiveStatus } from "./pipes.ts";

const NativeDialogMessage = UiSchema.TaggedEnum({
  ReadScreen: { lines: Schema.Array(Schema.String) },
  FailedScreenRead: { error: Schema.String },
  UpdatedCommand: { value: Schema.String },
  SubmittedCommand: {},
  SucceededSendCommand: {},
  FailedSendCommand: { error: Schema.String },
  RequestedCloseDialog: {},
  ClosedDialog: {},
});

/** Sends one command line to the scene (`POST /__scene/command`). */
export class SendDialogCommand extends Command.Service<SendDialogCommand>()("vgpu/SendDialogCommand", {
  args: { command: Schema.String },
  success: NativeDialogMessage,
}) {}

export const sendDialogCommandLayer = SendDialogCommand.toLayer(({ command }) =>
  Effect.tryPromise(() => postScene("command", { command })).pipe(
    Effect.match({
      onSuccess: () => NativeDialogMessage.SucceededSendCommand(),
      onFailure: ({ cause }) => NativeDialogMessage.FailedSendCommand({ error: cause instanceof Error ? cause.message : "Command failed" }),
    }),
  ),
);

const NativeDialogEvents = UiSchema.TaggedEnum({ RequestedClose: {} });

const NativeDialogDef = Html.component({
  name: "NativeDialog",
  props: Schema.Struct({ open: Schema.Boolean, runtime: RuntimeViewSchema, env: EnvSchema }),
  model: Schema.Struct({ screen: Schema.Array(Schema.String), input: Schema.String, error: Schema.String, pending: Schema.Boolean }),
  message: NativeDialogMessage,
  events: NativeDialogEvents,
});

export const NativeDialog = NativeDialogDef.make({
  init: () => ({ screen: [], input: "", error: "", pending: false }),
  update: {
    ReadScreen: ($, { lines }) => $.evolve({ screen: lines }),
    FailedScreenRead: ($, { error }) => $.evolve({ error }),
    UpdatedCommand: ($, { value }) => $.evolve({ input: value }),
    SubmittedCommand: ($) => {
      const command = $.model.input.trim();
      if (!command || $.model.pending) return $.model;
      return $.evolve({ pending: true, error: "" }).run(SendDialogCommand.make({ command }));
    },
    SucceededSendCommand: ($) => $.evolve({ pending: false, input: "" }),
    FailedSendCommand: ($, { error }) => $.evolve({ pending: false, error }),
    // Escape, the close button and a forced close all ask the lab to close; opening again starts with no error.
    RequestedCloseDialog: ($) => $.evolve({ error: "" }).emit(NativeDialogEvents.RequestedClose()),
    ClosedDialog: ($) => ($.props.open ? $.evolve({ error: "" }).emit(NativeDialogEvents.RequestedClose()) : $.model),
  },
  view: (h, model) => {
    const { open, runtime, env } = h.props;
    const { screen, input, error, pending } = model;
    return h.dialog
      .class("native-preview-dialog")
      .modal(open)
      .on("cancel", NativeDialogMessage.RequestedCloseDialog())
      .on("close", NativeDialogMessage.ClosedDialog())
      .onMount(
        ReadNativeScreen({ open, visible: env.visible }).pipe(
          Mount.map((read) => ("lines" in read ? NativeDialogMessage.ReadScreen({ lines: read.lines }) : NativeDialogMessage.FailedScreenRead({ error: read.error }))),
        ),
      )
      .children(
        h.div.class("native-dialog-heading").children(
          h.div.children(
            h.span.class("eyebrow").children(isBrowserConcept ? "PUBLIC CONCEPT / BROWSER COMPUTE" : "THE ACTUAL THING"),
            h.h2.children(isBrowserConcept ? "Inside the running workload." : "Native phux. Real process."),
          ),
          h.button
            .attr("aria-label", isBrowserConcept ? "Close runtime inspector" : "Close real terminal")
            .on("click", NativeDialogMessage.RequestedCloseDialog())
            .children("×"),
        ),
        h.p.children(
          "Try ", h.code.children("color cyan"), ", ", h.code.children("shape wave"), ", or ", h.code.children("speed 2"),
          ". Close this view; the process stays. ",
          isBrowserConcept
            ? "This concept runs computation in a browser worker. phux hosts and client frames illustrate the connection model."
            : "This server is isolated from your usual phux sessions.",
        ),
        h.div.class("native-screen-label").children(
          h.span.children(isBrowserConcept ? "vgpu / browser worker" : "vgpu / native PTY"),
          h.span.children(isBrowserConcept ? "WORKLOAD SNAPSHOT · 500ms" : "PHUX SNAPSHOT VIEW · 500ms"),
        ),
        GhosttySurface(h, {
          props: surfaceProps({
            className: "native-screen ghostty-native-screen",
            label: isBrowserConcept ? "Browser workload output" : "Native phux snapshot output",
            vt: snapshotFrame(screen.length ? screen : [isBrowserConcept ? "Reading browser worker…" : "Reading native terminal…"]),
            fontSize: 12,
            active: open,
            visible: env.visible,
          }),
        }),
        h.form.class("console-input native-screen-input").on("submit", NativeDialogMessage.SubmittedCommand()).children(
          h.label.attr("for", "native-scene-command").children("❯"),
          h.input
            .id("native-scene-command")
            .attrs({
              "aria-label": isBrowserConcept ? "Browser scene command" : "Command in native phux session",
              placeholder: "shape sphere",
              autocomplete: "off",
              spellcheck: "false",
            })
            .value(input)
            .disabled(pending)
            .on("input", ({ value }) => NativeDialogMessage.UpdatedCommand({ value })),
          h.button
            .attrs({ type: "submit", "aria-label": isBrowserConcept ? "Apply browser scene command" : "Send command to native session" })
            .disabled(pending)
            .children("↵"),
        ),
        error && h.p.class("console-error").attr("role", "alert").children(error),
        h.div.class("native-dialog-foot").children(
          LiveStatus(h, runtime.state),
          h.span.children(isBrowserConcept ? "CONCEPT / NOT A NATIVE PHUX SESSION" : "LOCAL PREVIEW / DISPOSABLE SESSION"),
        ),
      );
  },
});
