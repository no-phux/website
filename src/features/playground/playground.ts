/**
 * The browser-local phux multiplexer, rendered as an Effect UI island.
 *
 * The view renders both the script-free first frame and every hydrated update;
 * browser.ts owns the surround (DOM events, window.phuxDemo and WebMCP) through
 * one engine mount on the root element. All state transitions are the pure
 * functions in scenario.ts, so the server HTML and the live workspace agree.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { docsHref } from "../../lib/site";
import { statusWord } from "../../lib/vocabulary";
import { PlaygroundRuntime } from "./browser";
import {
  demoSnapshot,
  DemoStateSchema,
  initialState,
  LOGS_LINES,
  paneStateText,
  PLAYGROUND,
  type DemoFinish,
  type DemoState,
  type PaneName,
  type TerminalLine,
} from "./scenario";

export const PlaygroundProps = Schema.Struct({});
export type PlaygroundProps = typeof PlaygroundProps.Type;

const PlaygroundMessage = UiSchema.TaggedEnum({
  Synced: { state: DemoStateSchema },
});

const finishLabels: Record<DemoFinish, string> = {
  arena: "Arena finish",
  graphite: "Graphite finish",
  silt: "Silt finish",
  stardust: "Stardust finish",
};

const paneTabs: ReadonlyArray<{ readonly name: PaneName; readonly id: string; readonly label: string }> = [
  { name: "human", id: "@1", label: "shell" },
  { name: "agent", id: "@2", label: "claude" },
  { name: "logs", id: "@3", label: "logs" },
];

function Transcript<M>(
  h: Html.H<M>,
  lines: readonly TerminalLine[],
  output: "human" | "agent" | "logs",
) {
  const outputAttr = output === "human" ? "data-demo-human-output" : output === "agent" ? "data-demo-output" : undefined;
  return h.div
    .class("transcript")
    .attrs(outputAttr ? { [outputAttr]: "" } : {})
    .children(
      lines.map((line, index) =>
        h.span.key(`${index}-${line.kind}`).class(`t-line t-${line.kind}`).children(line.text),
      ),
    );
}

function PromptRow<M>(h: Html.H<M>) {
  return h.form
    .class("prompt-row")
    .attrs({ "data-demo-form": "", autocomplete: "off" })
    .children(
      h.label
        .class("prompt-sig")
        .attr("for", "hero-phux-cmd")
        .children(
          h.span.class("prompt-dir").children("~/api"),
          " ",
          h.span.class("prompt-mark").children("$"),
        ),
      h.input
        .class("prompt-input")
        .attrs({
          id: "hero-phux-cmd",
          type: "text",
          "data-demo-input": "",
          "aria-label": "phux demo command",
          placeholder: "phux run @2 cargo test",
          autocapitalize: "off",
          autocomplete: "off",
          spellcheck: "false",
        }),
      h.span.class("prompt-hint").attr("aria-hidden", "true").children("↵"),
    );
}

function PlaygroundWorkspace<M>(h: Html.H<M>, model: DemoState) {
  const agentStatus = model.testRuns > 0 ? "done" : "idle";
  const current = paneStateText(demoSnapshot(model));

  return [
    h.div.class("stage-aura").attr("aria-hidden", "true"),
    h.section
      .class("chassis")
      .attrs({ "data-playground": "", "data-demo-ready": "", "aria-label": "Interactive phux multiplexer demo" })
      .children(
        h.header.class("chrome").children(
          h.div.class("session-id").children(
            h.span.class("live-dot").attr("aria-hidden", "true"),
            h.span.class("session-name").children("phux"),
            h.span.class("session-sep").attr("aria-hidden", "true").children("/"),
            h.span.class("session-tag").children("session:dev"),
          ),
          h.div
            .class("pane-tabs")
            .attrs({ role: "group", "aria-label": "Focus a pane" })
            .children(
              paneTabs
                .filter((tab) => tab.name !== "logs" || model.split)
                .map((tab) =>
                  h.button
                    .key(tab.name)
                    .attrs({
                      type: "button",
                      "data-demo-tab": tab.name,
                      "data-demo-action": tab.name === "human" ? "focus-human" : tab.name === "agent" ? "focus-agent" : "focus-logs",
                      "aria-pressed": String(model.focused === tab.name),
                    })
                    .children(h.span.class("tab-id").children(tab.id), " ", tab.label),
                ),
            ),
          h.div.class("chrome-tools").children(
            h.div
              .class("finishes")
              .attrs({ role: "group", "aria-label": "Terminal finish" })
              .children(
                PLAYGROUND.finishes.map((finish) =>
                  h.button
                    .key(finish)
                    .class(`swatch swatch-${finish}`)
                    .attrs({
                      type: "button",
                      "data-demo-finish": finish,
                      "aria-label": finishLabels[finish],
                      "aria-pressed": String(model.finish === finish),
                      title: finishLabels[finish],
                    }),
                ),
              ),
            h.button
              .class("tool-btn")
              .attrs({
                type: "button",
                "data-demo-action": model.split ? "close-logs" : "split",
                "aria-label": model.split ? "Close split pane" : "Split pane",
              })
              .children(model.split ? "Close @3" : "Split"),
            h.button
              .class("tool-btn tool-quiet")
              .attrs({ type: "button", "data-demo-action": "reset" })
              .children("Reset"),
          ),
        ),
        h.div.class("panes").children(
          h.section
            .class("pane")
            .attrs({
              "data-demo-pane": "human",
              "data-demo-selected": model.focused === "human" ? "" : undefined,
            })
            .children(
              h.div.class("pane-head").children(
                h.h2.class("pane-title").children(h.span.class("pane-id").children("@1"), " ", "shell"),
                h.span.class("pane-meta").children("~/api"),
              ),
              h.div.class("pane-body").children(Transcript(h, model.humanLines, "human"), PromptRow(h)),
            ),
          h.section
            .class("pane")
            .attrs({
              "data-demo-pane": "agent",
              "data-demo-selected": model.focused === "agent" ? "" : undefined,
            })
            .children(
              h.div.class("pane-head").children(
                h.h2.class("pane-title").children(h.span.class("pane-id").children("@2"), " ", "claude"),
                h.span
                  .class("status-pill")
                  .attr("data-demo-agent-status", agentStatus)
                  .children(statusWord(agentStatus)),
              ),
              h.div.class("pane-body").children(Transcript(h, model.agentLines, "agent")),
            ),
          model.split &&
            h.section
              .class("pane pane-split")
              .attrs({
                "data-demo-pane": "logs",
                "data-demo-selected": model.focused === "logs" ? "" : undefined,
              })
              .children(
                h.div.class("pane-head").children(
                  h.h2.class("pane-title").children(h.span.class("pane-id").children("@3"), " ", "logs"),
                  h.button
                    .class("pane-close")
                    .attrs({
                      type: "button",
                      "data-demo-action": "close-logs",
                      "aria-label": "Close pane @3",
                    })
                    .children("×"),
                ),
                h.div.class("pane-body").children(Transcript(h, LOGS_LINES, "logs")),
              ),
        ),
        model.jsonOpen &&
          h.div
            .class("json-drawer")
            .attr("data-demo-json-drawer", "")
            .children(
              h.div.class("json-head").children(
                h.span.children("phux ls --json"),
                h.span.class("json-hint").children("live pane state"),
              ),
              h.pre.class("json-code").attr("data-demo-json", "").children(current),
            ),
        h.footer.class("statusbar").children(
          h.div
            .class("cmd-chips")
            .attrs({ role: "group", "aria-label": "Quick phux commands" })
            .children(
              h.button
                .class("cmd-chip cmd-primary")
                .attrs({ type: "button", "data-demo-cmd": "phux run @2 cargo test" })
                .children(h.span.attr("aria-hidden", "true").children("▶"), " phux run @2 cargo test"),
              h.button
                .class("cmd-chip")
                .attrs({ type: "button", "data-demo-cmd": "phux snapshot @2" })
                .children("phux snapshot @2"),
              h.button
                .class("cmd-chip")
                .attrs({
                  type: "button",
                  "data-demo-action": "inspect-json",
                  "aria-expanded": String(model.jsonOpen),
                })
                .children("JSON"),
            ),
          h.div.class("status-meta").children(
            h.span.class("status-count").attr("data-demo-count", "").children(`${model.split ? 3 : 2} panes`),
            h.span.class("status-sep").attr("aria-hidden", "true").children("·"),
            h.a.class("hosted-link").attr("href", "/embed").children(
              "Hosted Linux shell ",
              h.span.attr("aria-hidden", "true").children("↗"),
            ),
          ),
        ),
        h.p
          .class("sr-status")
          .attrs({ "data-demo-status": "", role: "status", "aria-live": "polite" })
          .children(model.lastEvent),
      ),
    h.div.class("stage-foot").children(
      h.p.class("stage-note").children(PLAYGROUND.note),
      h.div.class("stage-links").children(
        h.a.attr("href", PLAYGROUND.manifest).children(
          "Agent manifest ",
          h.span.attr("aria-hidden", "true").children("↗"),
        ),
        h.a.attr("href", docsHref("/remote")).children(
          "Set up remote access ",
          h.span.attr("aria-hidden", "true").children("↗"),
        ),
      ),
    ),
  ];
}

export const Playground = Html.component({
  name: "Playground",
  props: PlaygroundProps,
  model: DemoStateSchema,
  message: PlaygroundMessage,
}).make({
  init: () => initialState,
  update: {
    Synced: ($, { state }) => $.evolve(state),
  },
  view: (h, model) =>
    h.div
      .class("pg-stage")
      .id("live-workspace")
      .attrs({
        "data-finish": model.finish,
        "data-demo-split": String(model.split),
        "data-demo-ready": "",
      })
      .onMount(
        PlaygroundRuntime({}).pipe(Mount.map((state) => PlaygroundMessage.Synced({ state }))),
      )
      .children(PlaygroundWorkspace(h, model)),
});
