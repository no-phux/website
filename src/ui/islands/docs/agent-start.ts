/**
 * The overview's "Use an agent" handoff: the prompt as selectable text, a
 * Fluid button that copies it, and the agent links. The prompt and links
 * read without JavaScript; the copy reports its outcome in a live region.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Button } from "../../../vendor/effect-ui/fluid/button.ts";
import { engineMount } from "../../engine.ts";

export const DocsAgentStartProps = Schema.Struct({
  prompt: Schema.String,
  searchText: Schema.String,
  searchExample: Schema.String,
});
export type DocsAgentStartProps = typeof DocsAgentStartProps.Type;

const DocsAgentStartMessage = UiSchema.TaggedEnum({ PressedCopyPrompt: { copied: Schema.Boolean } });

/** Copies the given text on each press; the write starts inside the press. */
export const CopyTextOnPress = engineMount(
  "CopyTextOnPress",
  { args: { text: Schema.String } },
  {
    acquire: (button: HTMLButtonElement, args, emit: (copied: boolean) => void) => {
      const state = { text: args.text, live: true };
      const press = () => {
        let write: Promise<void>;
        try {
          write = navigator.clipboard.writeText(state.text);
        } catch (error) {
          write = Promise.reject(error);
        }
        write.then(
          () => state.live && emit(true),
          () => state.live && emit(false),
        );
      };
      button.addEventListener("click", press);
      return { state, stop: () => button.removeEventListener("click", press) };
    },
    update: (handle, { text }) => {
      handle.state.text = text;
    },
    release: (handle) => {
      handle.state.live = false;
      handle.stop();
    },
  },
);

export const DocsAgentStart = Html.component({
  name: "DocsAgentStart",
  props: DocsAgentStartProps,
  model: Schema.Struct({ status: Schema.String }),
  message: DocsAgentStartMessage,
  restore: false,
}).make({
  init: () => ({ status: "" }),
  update: {
    PressedCopyPrompt: ($, { copied }) =>
      $.evolve({ status: copied ? "Agent prompt copied." : "Copy unavailable. Select the prompt and copy it manually." }),
  },
  view: (h, model) =>
    h.section
      .class("overview-agent")
      .attr("aria-labelledby", "use-an-agent")
      .children(
        h.h2.id("use-an-agent").children("Use an agent"),
        h.div
          .class("agent-prompt")
          .children(
            h.pre.children(h.props.prompt),
            Button(h, { variant: "tertiary", children: ["Copy agent prompt"], className: "agent-prompt-copy" }).onMount(
              CopyTextOnPress({ text: h.props.prompt }).pipe(Mount.map((copied) => DocsAgentStartMessage.PressedCopyPrompt({ copied }))),
            ),
            h.span.attrs({ role: "status", "aria-live": "polite" }).children(model.status),
          ),
        h.p
          .class("agent-links")
          .children(
            h.a.attr("href", "/agents#agent-setup").children("Agent integrations →"),
            h.a.attr("href", "/agents#mcp").children("MCP →"),
          ),
        h.p
          .class("agent-search")
          .children(
            h.props.searchText,
            " ",
            h.a.attr("href", h.props.searchExample).children(h.code.children(h.props.searchExample)),
          ),
      ),
});
