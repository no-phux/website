/**
 * The install controls under the live browser demo: one tab per install, the
 * command to copy (or Rune's download), and the iPhone beta. Explanatory
 * detail stays in the installation guide.
 */
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { phones, wireBetaRequest } from "../../../lib/beta";
import { desktopFirstOpen, installTargets, iosDownload, runeDownload, runeInstall } from "../../../lib/install";
import { SITE } from "../../../lib/site";
import { engineMount } from "../../engine.ts";

const label = (item: (typeof installTargets)[number]) => (item.id === "mobile" ? phones.ios.label : item.label);

const InstallHookMessage = UiSchema.TaggedEnum({
  ClickedTarget: { id: Schema.String },
  PressedTargetKey: { index: Schema.Number, key: Schema.String },
  ClickedCopy: { text: Schema.String },
  CompletedCopy: { copied: Schema.Boolean },
  CompletedCopyReset: { serial: Schema.Number },
  ClickedShare: {},
});

/** Copies a command; when the clipboard refuses, selects it so ⌘C / long-press still works. */
export class CopyInstall extends Command.Service<CopyInstall>()("vgpu/CopyInstall", {
  args: { text: Schema.String },
  success: InstallHookMessage,
}) {}

/** From a phone, the computer is the real destination: send it the command or the download. */
export class ShareInstall extends Command.Service<ShareInstall>()("vgpu/ShareInstall", {
  args: { desktop: Schema.Boolean, command: Schema.String },
}) {}

export const installHookLayer = Layer.mergeAll(
  CopyInstall.toLayer(({ text }) =>
    Effect.promise(async () => {
      try {
        await navigator.clipboard.writeText(text);
        return InstallHookMessage.CompletedCopy({ copied: true });
      } catch {
        const code = document.querySelector(".install-hook-line code");
        if (code) getSelection()?.selectAllChildren(code);
        return InstallHookMessage.CompletedCopy({ copied: false });
      }
    }),
  ),
  ShareInstall.toLayer(({ desktop, command }) =>
    Effect.promise(async () => {
      try {
        await navigator.share(desktop ? { title: "Phux Rune for Mac", url: new URL(runeDownload, SITE.url).href } : { title: "Install phux", text: command, url: SITE.url });
      } catch { /* The visitor dismissed the share sheet. */ }
    }),
  ),
);

const WaitForCopyReset = Command.make("WaitForCopyReset", { args: { serial: Schema.Number } }, ({ serial }) =>
  Effect.sleep("1800 millis").pipe(Effect.as(InstallHookMessage.CompletedCopyReset({ serial }))),
);

/** Wires the iPhone request form (src/lib/beta.ts) for as long as it is shown. */
const WireBetaRequest = engineMount("WireBetaRequest", { args: {} }, {
  acquire: (access: HTMLElement) =>
    wireBetaRequest(access.querySelector("form"), access.querySelector<HTMLElement>(".install-hook-status [role=status]")) ?? (() => {}),
  release: (dispose) => dispose(),
});

const InstallHookDef = Html.component({
  name: "InstallHook",
  props: Schema.Struct({ canShare: Schema.Boolean }),
  model: Schema.Struct({ target: Schema.String, status: Schema.String, copied: Schema.Boolean, serial: Schema.Number }),
  message: InstallHookMessage,
});

const TargetTab = Html.ref("InstallHook.target", "button");

export const InstallHook = InstallHookDef.make({
  init: () => ({ target: installTargets[0]!.id, status: "", copied: false, serial: 0 }),
  update: {
    ClickedTarget: ($, { id }) => $.evolve({ target: id, status: "", copied: false }),
    PressedTargetKey: ($, { index, key }) => {
      const delta = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
      if (!delta) return $.model;
      const next = installTargets[(index + delta + installTargets.length) % installTargets.length]!;
      // The arrow moves focus with the choice, as a tab list does.
      return $.evolve({ target: next.id, status: "", copied: false }).run(HtmlCommand.focus(TargetTab, (found) => found).pipe(Command.asNoop));
    },
    ClickedCopy: ($, { text }) => $.run(CopyInstall.make({ text })),
    CompletedCopy: ($, { copied }) => {
      const desktop = $.model.target === "rune";
      if (!copied) return $.evolve({ status: desktop ? runeInstall : "Press ⌘C / Ctrl+C to copy." });
      const serial = $.model.serial + 1;
      return $.evolve({ copied: true, status: "Copied.", serial }).run(WaitForCopyReset.make({ serial }));
    },
    CompletedCopyReset: ($, { serial }) => (serial === $.model.serial ? $.evolve({ copied: false }) : $.model),
    ClickedShare: ($) => {
      const target = installTargets.find((item) => item.id === $.model.target)!;
      return $.run(ShareInstall.make({ desktop: target.id === "rune", command: target.command }));
    },
  },
  view: (h, model) => {
    const target = installTargets.find((item) => item.id === model.target) ?? installTargets[0]!;
    const mobile = target.id === "mobile", desktop = target.id === "rune";
    const command = target.command;
    const copy = InstallHookMessage.ClickedCopy({ text: command });
    return h.section.class("install-hook").attr("aria-label", "Install phux").children(
      h.div.class("install-hook-tabs").attrs({ role: "group", "aria-label": "Choose an install" }).children(
        installTargets.map((item, index) => {
          const tab = h.button
            .key(item.id)
            .attrs({ type: "button", "aria-pressed": String(item.id === target.id) })
            .on("click", InstallHookMessage.ClickedTarget({ id: item.id }))
            .on("keydown", ({ key }) => (key === "ArrowRight" || key === "ArrowLeft" ? InstallHookMessage.PressedTargetKey({ index, key }) : undefined), { preventDefault: true })
            .children(label(item));
          return item.id === target.id ? tab.ref(TargetTab) : tab;
        }),
      ),
      mobile
        ? h.div.key("mobile").class("mobile-access install-hook-mobile").attr("data-mobile-access", "").onMount(WireBetaRequest({})).children(
            h.a.class("testflight-link").attrs({ "data-testflight-link": "", href: iosDownload, target: "_top" }).children("Open TestFlight ", h.span.attr("aria-hidden", "true").children("↗")),
            h.details.attr("data-email-invite", "").children(
              h.summary.children("Email an invite instead"),
              h.form.class("install-hook-line install-hook-request").attr("data-phone", "ios").children(
                h.input.attrs({
                  type: "email", name: "email", required: "", autocomplete: "email", inputmode: "email", enterkeyhint: "send",
                  autocapitalize: "none", spellcheck: "false", placeholder: phones.ios.placeholder, "aria-label": phones.ios.field,
                }),
                h.input.class("install-hook-trap").attrs({ type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }),
                h.button.attrs({ type: "submit", "aria-label": "Request access" }).children("↵"),
              ),
              h.p.class("install-hook-status").children(h.span.attrs({ role: "status", "aria-live": "polite" })),
            ),
          )
        : desktop
          ? [
              h.div.class("install-hook-line install-hook-download").children(
                h.span.class("install-hook-prompt").attr("aria-hidden", "true").children("↓"),
                h.span.class("install-hook-what").children("Phux for Apple-silicon Mac"),
                h.a.class("install-hook-copy").attr("href", runeDownload).children("Download"),
              ),
              h.p.class("install-hook-status").children(
                h.span.attrs({ role: "status", "aria-live": "polite" }).children(model.status || desktopFirstOpen),
                h.button.class("install-hook-alt").attrs({ type: "button", "aria-label": "Copy the Rune install command" }).on("click", InstallHookMessage.ClickedCopy({ text: runeInstall })).children(model.copied ? "Copied ✓" : "Terminal install"),
              ),
            ]
          : [
              h.div.class("install-hook-line").attr("data-copied", String(model.copied)).children(
                h.span.class("install-hook-prompt").attr("aria-hidden", "true").children("$"),
                h.code.on("click", copy).children(command),
                h.button.class("install-hook-copy").attrs({ type: "button", "aria-label": `Copy the ${target.label} install command` }).on("click", copy).children(model.copied ? "Copied ✓" : "Copy"),
              ),
              h.p.class("install-hook-status").attrs({ role: "status", "aria-live": "polite" }).children(model.status),
            ],
      !mobile && h.props.canShare && h.button.class("install-hook-share").attr("type", "button").on("click", InstallHookMessage.ClickedShare()).children("Share ↗"),
    );
  },
});
