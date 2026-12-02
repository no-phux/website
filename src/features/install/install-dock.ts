/**
 * The landing's "All platforms" dock: Fluid Tabs over the install targets.
 * CLI and Rune show their installer with Fluid's copy control; Rune adds its
 * downloads; Mobile swaps the command for native access and an optional
 * email invite. Every panel stays mounted (hidden), so the beta form keeps
 * its wiring (src/features/install/beta.ts), and the dock keeps one box across targets
 * (scripts/home-dock-checks.ts pins it). Targets change on click, focus or
 * arrow keys, as Fluid's Tabs do; hover only moves Fluid's highlight.
 *
 * The device-aware hero (src/features/install/platform.ts) picks a target through
 * src/features/install/install-events.ts; a pick made while the dock hydrates is
 * read on start.
 */
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { requestBeta } from "./beta.ts";
import { InputCopy } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { Input } from "../../vendor/effect-ui/fluid/input.ts";
import { Button, LinkButton } from "../../vendor/effect-ui/fluid/button.ts";
import { Tabs } from "../../vendor/effect-ui/fluid/tabs.ts";
import { cn } from "../../vendor/effect-ui/fluid/lib/utils.ts";

import { INSTALL_TARGET_EVENT, takeInstallTarget } from "./install-events.ts";

const Target = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  command: Schema.String,
  note: Schema.String,
});
const Download = Schema.Struct({ href: Schema.String, label: Schema.String });

export const InstallDockProps = Schema.Struct({
  targets: Schema.Array(Target),
  downloads: Schema.Array(Download),
  testflight: Schema.String,
});
export type InstallDockProps = typeof InstallDockProps.Type;

const InstallDockMessage = UiSchema.TaggedEnum({
  SelectedTarget: { value: Schema.String },
  RequestedTarget: { value: Schema.String },
  UpdatedBetaEmail: { value: Schema.String },
  SubmittedBetaForm: { website: Schema.String },
  CompletedRequestBeta: { ok: Schema.Boolean, note: Schema.String },
});

/** Posts the iPhone beta request (POST /api/beta, src/features/install/beta.ts). */
export class RequestBeta extends Command.Service<RequestBeta>()("install/RequestBeta", {
  args: { email: Schema.String, website: Schema.String },
  success: InstallDockMessage,
}) {}

/** Reads a target the hero asked for before the island was listening. */
export class ReadRequestedTarget extends Command.Service<ReadRequestedTarget>()("install/ReadRequestedTarget", {
  args: {},
  success: InstallDockMessage,
}) {}

/** The browser's Commands, provided by its island entry (InstallDock.island.ts). */
export const installDockBrowserLayer = Layer.mergeAll(
  RequestBeta.toLayer(({ email, website }) =>
    Effect.promise(() => requestBeta(email, website)).pipe(Effect.map((result) => InstallDockMessage.CompletedRequestBeta(result))),
  ),
  ReadRequestedTarget.toLayer(() =>
    Effect.sync(() => InstallDockMessage.RequestedTarget({ value: takeInstallTarget() ?? "" })),
  ),
);

const BetaEmail = Html.ref("InstallDock.betaEmail", "input");

const InstallDockDef = Html.component({
  name: "InstallDock",
  props: InstallDockProps,
  model: Schema.Struct({
    target: Schema.String,
    betaEmail: Schema.String,
    betaPending: Schema.Boolean,
    betaNote: Schema.String,
  }),
  message: InstallDockMessage,
});

const mobileAccess = InstallDockDef.fragment((h, model: { readonly betaEmail: string; readonly betaPending: boolean; readonly betaNote: string }) =>
  h.div
    .class("install-request mobile-access")
    .attr("data-mobile-access", "")
    .children(
      LinkButton(h, {
        href: h.props.testflight,
        children: ["Open TestFlight"],
        trailingIcon: h.span.attr("aria-hidden", "true").children("↗"),
        className: "testflight-link w-full",
      }).attr("data-testflight-link", ""),
      h.details
        .attr("data-email-invite", "")
        .children(
          h.summary.children("Email an invite instead"),
          h.form
            .id("beta-form")
            .attrs({ method: "post", action: "/api/beta", "data-phone": "ios" })
            .class("install-email-form")
            .on("submit", ({ fields }) => InstallDockMessage.SubmittedBetaForm({ website: fields["website"] ?? "" }))
            .children(
              h.label.attr("for", "beta-email").class("email-label").children("Invitation email"),
              Input(h, {
                id: "beta-email",
                name: "email",
                type: "email",
                value: model.betaEmail,
                onUpdate: ({ value }) => InstallDockMessage.UpdatedBetaEmail({ value }),
                required: true,
                placeholder: "Apple Account email",
                ariaLabel: "Email address for the TestFlight invite",
              }).ref(BetaEmail).attrs({
                autocomplete: "email",
                inputmode: "email",
                enterkeyhint: "send",
                autocapitalize: "none",
                spellcheck: "false",
              }),
              h.input
                .attrs({ type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" })
                .class("install-trap"),
              Button(h, { type: "submit", children: ["Send invitation"], disabled: model.betaPending }).attr("data-invite-submit", ""),
            ),
        ),
      // The request's outcome (src/features/install/beta.ts) belongs to this panel, so
      // another target never shows it.
      h.p.id("beta-note").class("copy-status").attrs({ role: "status", "aria-live": "polite" }).children(model.betaNote),
    ),
);

const commandPanel = InstallDockDef.fragment((h, target: typeof Target.Type) =>
  h.div
    .class("install-line")
    .children(
      target.id === "rune" &&
        h.span
          .id("install-download")
          .class("install-download")
          .children(h.props.downloads.map((download) => h.a.key(download.href).attr("href", download.href).children(download.label))),
      InputCopy(h, {
        key: target.id,
        props: {
          id: `install-${target.id}-copy`,
          value: target.command,
          variant: "button",
          accessibleLabel: target.id === "rune" ? "Copy the Rune install command" : "Copy install command",
          className: "install-copy-field",
        },
      }),
    ),
);

export const InstallDock = InstallDockDef.make({
  init: ($) =>
    $.set({ target: $.props.targets[0]?.id ?? "cli", betaEmail: "", betaPending: false, betaNote: "" }).run(
      ReadRequestedTarget.make({}),
    ),
  update: {
    SelectedTarget: ($, { value }) => $.evolve({ target: value }),
    UpdatedBetaEmail: ($, { value }) => $.evolve({ betaEmail: value }),
    // Sending dismisses the keyboard: the answer is a note, not more typing.
    SubmittedBetaForm: ($, { website }) =>
      $.model.betaPending
        ? $.model
        : $.evolve({ betaPending: true })
            .run(RequestBeta.make({ email: $.model.betaEmail.trim(), website }))
            .run(HtmlCommand.blur(BetaEmail, (found) => found).pipe(Command.asNoop)),
    CompletedRequestBeta: ($, { ok, note }) =>
      $.evolve({ betaPending: false, betaNote: note, betaEmail: (email) => (ok ? "" : email) }),
    RequestedTarget: ($, { value }) =>
      $.props.targets.some((target) => target.id === value) ? $.evolve({ target: value }) : $.model,
  },
  view: (h, model) => {
    const current = h.props.targets.find((target) => target.id === model.target) ?? h.props.targets[0];
    return h.div
      .id("install")
      .class("install")
      .attrs({ "data-install": "", "data-install-current": model.target, "aria-label": "Install phux" })
      .children(
        Tabs(h, {
          key: "install-targets",
          value: model.target,
          ariaLabel: "Choose an install",
          activateOnFocus: true,
          keepMounted: true,
          className: "install-tabs",
          onSelected: (value) => InstallDockMessage.SelectedTarget({ value }),
          items: h.props.targets.map((target) => ({
            value: target.id,
            label: target.label,
            keepMounted: true,
            panel: h.div
              .class("install-stage")
              .children(target.command === "" ? mobileAccess(h, model) : commandPanel(h, target)),
          })),
        }),
        // Every note shares one cell, so the longest sets the height and a
        // switch moves nothing; only the current one is visible.
        h.p
          .id("install-note")
          .class("install-note grid")
          .children(
            h.props.targets.map((target) =>
              h.span
                .key(target.id)
                .attr("aria-hidden", target.id === current?.id ? undefined : "true")
                .class(cn("col-start-1 row-start-1", target.id !== current?.id && "invisible"))
                .children(target.note),
            ),
          ),
      );
  },
  subscriptions: () => [
    HtmlSubscription.onCustomEvent(INSTALL_TARGET_EVENT, ({ detail }) => {
      // Heard live: the request needs no replay on a later read.
      takeInstallTarget();
      return typeof detail === "string" ? InstallDockMessage.RequestedTarget({ value: detail }) : undefined;
    }),
  ],
});
