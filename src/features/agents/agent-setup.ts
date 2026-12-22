/**
 * The landing's "Bring the agent you already use": Fluid Tabs over the agent
 * integrations (src/data/agents.ts). A panel holds what changes for that
 * agent, the line that sets it up, how to see that it worked, and a real
 * capture when there is one. Every panel stays mounted, so all of it is in
 * the HTML; without JavaScript the panels stack (agents.css).
 */
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { InputCopy } from "../../vendor/effect-ui/fluid/input-copy.ts";
import { Tabs } from "../../vendor/effect-ui/fluid/tabs.ts";

const Agent = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  href: Schema.String,
  headline: Schema.String,
  gains: Schema.Array(Schema.Struct({ title: Schema.String, text: Schema.String })),
  install: Schema.Array(Schema.String),
  installNote: Schema.optional(Schema.String),
  check: Schema.String,
  checkOutput: Schema.optional(Schema.String),
  picture: Schema.optional(
    Schema.Struct({ desktop: Schema.String, phone: Schema.optional(Schema.String), alt: Schema.String, caption: Schema.String }),
  ),
});
type Agent = typeof Agent.Type;

export const AgentSetupProps = Schema.Struct({ agents: Schema.Array(Agent) });
export type AgentSetupProps = typeof AgentSetupProps.Type;

const AgentSetupMessage = UiSchema.TaggedEnum({ SelectedAgent: { id: Schema.String } });

const AgentSetupDef = Html.component({
  name: "AgentSetup",
  props: AgentSetupProps,
  model: Schema.Struct({ agent: Schema.String }),
  message: AgentSetupMessage,
});

const Picture = AgentSetupDef.fragment((h, picture: NonNullable<Agent["picture"]>) =>
  h.figure
    .class("agent-picture")
    .children(
      h.div
        .class("agent-picture-stage")
        .attr("data-phone", picture.phone ? "" : undefined)
        .children(
          h.img
            .class("agent-picture-desktop")
            .attrs({ src: picture.desktop, alt: picture.alt, width: "1800", height: "1080", loading: "lazy", decoding: "async" }),
          picture.phone && h.img
            .class("agent-picture-phone")
            .attrs({ src: picture.phone, alt: "", width: "720", height: "1440", loading: "lazy", decoding: "async" }),
        ),
      h.figcaption.children(picture.caption),
    ),
);

const Gains = AgentSetupDef.fragment((h, agent: Agent) =>
  h.dl
    .class("agent-gains")
    .children(agent.gains.map(({ title, text }) => h.div.key(title).children(h.dt.children(title), h.dd.children(text)))),
);

const Setup = AgentSetupDef.fragment((h, agent: Agent) =>
  h.div
    .class("agent-steps")
    .children(
      h.div.children(
        h.h4.children("Set it up"),
        agent.install.map((command, index) =>
          InputCopy(h, {
            key: `${agent.id}-${index}`,
            props: {
              id: `agent-${agent.id}-copy-${index}`,
              value: command,
              variant: "button",
              accessibleLabel: `Copy: ${command}`,
              className: "agent-copy",
            },
          }),
        ),
        agent.installNote && h.p.class("agent-note").children(agent.installNote),
      ),
      h.div.children(
        h.h4.children("See that it worked"),
        h.p.class("agent-note").children(agent.check),
        agent.checkOutput && h.pre.class("agent-output").children(agent.checkOutput),
      ),
      h.a
        .class("pillar-link")
        .attr("href", agent.href)
        .children(agent.id === "other" ? "Connect any agent " : `${agent.name} guide `, h.span.attr("aria-hidden", "true").children("↗")),
    ),
);

export const AgentSetup = AgentSetupDef.make({
  init: ({ props }) => ({ agent: props.agents[0]?.id ?? "" }),
  update: { SelectedAgent: ($, { id }) => $.evolve({ agent: id }) },
  view: (h, model) =>
    h.div.class("agent-setup").children(
      Tabs(h, {
        key: "agents",
        value: model.agent,
        ariaLabel: "Choose your agent",
        activateOnFocus: true,
        keepMounted: true,
        className: "agent-tabs",
        onSelected: (id) => AgentSetupMessage.SelectedAgent({ id }),
        items: h.props.agents.map((agent) => ({
          value: agent.id,
          label: agent.name,
          keepMounted: true,
          panel: h.div
            .class("agent-panel")
            .attr("data-pictured", agent.picture ? "" : undefined)
            .children(
              h.div.class("agent-words").children(h.h3.children(agent.headline), Gains(h, agent)),
              agent.picture && Picture(h, agent.picture),
              Setup(h, agent),
            ),
        })),
      }),
    ),
});
