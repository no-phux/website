/**
 * The compact icon row beside a documentation page's title: copy the page as
 * Markdown, view the Markdown, view the source. The links work without
 * JavaScript; copying is progressive enhancement and reports its outcome in
 * a polite live region.
 *
 * The clipboard write starts inside the press itself (`CopyMarkdownOnPress`),
 * before the Markdown arrives: WebKit only accepts a write that begins in the
 * gesture, even when its content comes later.
 */
import { Command, Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { Button, LinkButton } from "../../../vendor/effect-ui/fluid/button.ts";
import { engineMount } from "../../../ui/engine.ts";
import { CheckIcon, CopyIcon, MarkdownIcon, SourceIcon } from "./icons.ts";

export const DocsPageActionsProps = Schema.Struct({
  /** The page's Markdown twin, `/<page>.md`. */
  markdownUrl: Schema.String,
  sourceUrl: Schema.NullOr(Schema.String),
});
export type DocsPageActionsProps = typeof DocsPageActionsProps.Type;

const CopyEvent = Schema.Literals(["ready", "started", "copied", "failed"]);
type CopyEvent = typeof CopyEvent.Type;

const DocsPageActionsMessage = UiSchema.TaggedEnum({
  UpdatedCopy: { event: CopyEvent },
  CompletedWaitBeforeReset: {},
});

const RESET_AFTER = "2 seconds";

/** Waits before the copied check turns back into the copy icon. */
const WaitBeforeReset = Command.make("docs/WaitBeforeReset", { mode: "switch" }, () =>
  Effect.sleep(RESET_AFTER).pipe(Effect.as(DocsPageActionsMessage.CompletedWaitBeforeReset())),
);

async function readMarkdown(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Markdown unavailable");
  return new Blob([await response.text()], { type: "text/plain" });
}

/** Copies the page's Markdown on each press of the button it is mounted on. */
export const CopyMarkdownOnPress = engineMount(
  "CopyMarkdownOnPress",
  { args: { url: Schema.String } },
  {
    acquire: (button: HTMLButtonElement, args, emit: (event: CopyEvent) => void) => {
      const state = { url: args.url, live: true };
      const press = () => {
        emit("started");
        let write: Promise<void>;
        try {
          write = navigator.clipboard.write([new ClipboardItem({ "text/plain": readMarkdown(state.url) })]);
        } catch (error) {
          write = Promise.reject(error);
        }
        write.then(
          () => state.live && emit("copied"),
          () => state.live && emit("failed"),
        );
      };
      button.addEventListener("click", press);
      emit("ready");
      return { state, stop: () => button.removeEventListener("click", press) };
    },
    update: (handle, { url }) => {
      handle.state.url = url;
    },
    release: (handle) => {
      handle.state.live = false;
      handle.stop();
    },
  },
);

const iconLink = { variant: "ghost", buttonSize: "icon", className: "reader-icon-button" } as const;

export const DocsPageActions = Html.component({
  name: "DocsPageActions",
  props: DocsPageActionsProps,
  model: Schema.Struct({ ready: Schema.Boolean, copying: Schema.Boolean, copied: Schema.Boolean, status: Schema.String }),
  message: DocsPageActionsMessage,
  restore: false,
}).make({
  init: () => ({ ready: false, copying: false, copied: false, status: "" }),
  update: {
    UpdatedCopy: ($, { event }) => {
      switch (event) {
        case "ready":
          return $.evolve({ ready: true });
        case "started":
          return $.evolve({ copying: true, status: "" });
        case "copied":
          return $.evolve({ copying: false, copied: true, status: "Page copied as Markdown." }).run(WaitBeforeReset.make({}));
        case "failed":
          return $.evolve({ copying: false, status: "Copy unavailable. View the Markdown and copy the text manually." });
      }
    },
    CompletedWaitBeforeReset: ($) => $.evolve({ copied: false }),
  },
  view: (h, model) =>
    h.div
      .class("reader-actions")
      .attr("data-page-actions", "")
      .children(
        Button(h, {
          ...iconLink,
          disabled: !model.ready || model.copying,
          ariaLabel: "Copy page for agent",
          children: [model.copied ? CheckIcon(h) : CopyIcon(h)],
        })
          .attr("title", "Copy page for agent")
          .onMount(
            CopyMarkdownOnPress({ url: h.props.markdownUrl }).pipe(
              Mount.map((event) => DocsPageActionsMessage.UpdatedCopy({ event })),
            ),
          ),
        LinkButton(h, { ...iconLink, href: h.props.markdownUrl, ariaLabel: "Open Markdown", children: [MarkdownIcon(h)] }).attr(
          "title",
          "Open Markdown",
        ),
        h.props.sourceUrl !== null &&
          LinkButton(h, { ...iconLink, href: h.props.sourceUrl, ariaLabel: "View source on GitHub", children: [SourceIcon(h)] }).attrs({
            title: "View source on GitHub",
            target: "_blank",
            rel: "noopener noreferrer",
          }),
        h.span.class("reader-actions-status").attrs({ role: "status", "aria-live": "polite" }).children(model.status),
      ),
});
