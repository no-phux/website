/**
 * Server renderers for the install dock and copyable commands. Browser-only
 * commands are supplied for rendering but never run on the server.
 */
import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { InputCopy, InputCopyWrite, type InputCopyProps } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { InstallDock, ReadRequestedTarget, RequestBeta, type InstallDockProps } from "./install-dock.ts";
import { islandOptions, renderIsland } from "../../ui/render.ts";

const copyServerLayer = InputCopyWrite.toLayer(() => Effect.never);
/** A shell command with Fluid's copy control (InputCopy). */
export const renderCopyCommand = (props: InputCopyProps) =>
  renderIsland(
    "CopyCommand",
    HtmlServer.renderToHtml(
      InputCopy,
      { variant: "button", ...props, className: `copy-command ${props.className ?? ""}`.trim() },
      islandOptions("CopyCommand"),
    ).pipe(Effect.provide(copyServerLayer)),
  );

export const renderInstallDock = (props: InstallDockProps) =>
  renderIsland(
    "InstallDock",
    HtmlServer.renderToHtml(InstallDock, props, islandOptions("InstallDock")).pipe(
      Effect.provide(
        Layer.mergeAll(copyServerLayer, RequestBeta.toLayer(() => Effect.never), ReadRequestedTarget.toLayer(() => Effect.never)),
      ),
    ),
  );
