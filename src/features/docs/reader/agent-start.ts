/**
 * The docs home's agent handoff: the prompt as selectable text, a
 * Fluid button that copies it, and the agent links. The prompt and links
 * read without JavaScript; the copy reports its outcome in a live region.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Button } from "../../../vendor/effect-ui/fluid/button.ts";
import { CopyTextOnPress } from "../../../ui/press.ts";

export const DocsAgentStartProps = Schema.Struct({
  prompt: Schema.String,
});
export type DocsAgentStartProps = typeof DocsAgentStartProps.Type;

const DocsAgentStartMessage = UiSchema.TaggedEnum({ PressedCopyPrompt: { copied: Schema.Boolean } });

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
      .id("use-an-agent")
      .attr("aria-labelledby", "hand-it-to-your-agent")
      .children(
        h.h2.id("hand-it-to-your-agent").children("Hand it to your agent"),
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
            h.a.attr("href", "/terminal-mcp").children("Terminals over MCP →"),
            h.a.attr("href", "/terminal-mcp#docs-mcp-server").children("These docs over MCP →"),
          ),
      ),
});
