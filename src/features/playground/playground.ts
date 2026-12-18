import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { PlaygroundRuntime } from "./browser";
import { waves } from "./scenario";

export const PlaygroundProps = Schema.Struct({});
export type PlaygroundProps = typeof PlaygroundProps.Type;

export const Playground = Html.component({
  name: "Playground",
  props: PlaygroundProps,
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({}),
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const icon = (d: string) => h.svg.attrs({
      width: "18", height: "18", viewBox: "0 0 20 20", fill: "none", stroke: "currentColor",
      "stroke-width": "1.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true",
    }).children(h.path.attr("d", d));
    const action = (name: string, label: string, path: string) =>
      h.button.attrs({ type: "button", "data-action": name, title: label, "aria-label": label }).children(icon(path));
    return h.div.id("live-workspace").class("pg-stage").attrs({ role: "region", "aria-label": "Local PHUX workspace" }).onMount(PlaygroundRuntime({})).children(
      h.div.class("pg-window").children(
        h.div.class("pg-desk").children(
          h.p.class("pg-fallback").children(
            "PHUX runs in this tab with JavaScript and WebAssembly. ",
            h.a.class("hosted-link").attr("href", "/embed").children("Hosted shell ↗"),
          ),
          h.div.class("pg-away").children(
            h.strong.children("View detached"),
            h.span.class("pg-registry"),
            h.span.class("pg-progress"),
            h.button.attrs({ type: "button", "data-action": "attach" }).children("Reattach"),
          ),
          waves.map((_, index) =>
            h.button.key(String(index)).class("pg-pane").attrs({ type: "button", hidden: "" }).children(
              h.canvas.attr("aria-hidden", "true"),
              h.span.class("pg-name"),
              h.span.class("pg-error").attr("role", "status"),
            ),
          ),
          [1,2,3].map(id => h.div.key(`bar-${id}`).class("pg-divider").attrs({
            hidden: "", role: "separator", tabindex: "0", "aria-label": `Resize panes ${id}`,
          })),
        ),
        h.div.class("pg-bar").children(
          h.form.class("pg-line").children(
            h.label.attr("for", "wave").children("❯"),
            h.input.attrs({ id: "wave", value: waves[0]!, maxlength: "200", "aria-label": "JavaScript expression",
              spellcheck: "false", autocapitalize: "off", autocomplete: "off" }),
            h.button.attrs({ type: "submit", "aria-label": "Run expression", title: "Run expression" }).children(icon("M17 4v8H3m5-5-5 5 5 5")),
          ),
          h.div.class("pg-actions").children(
            action("pause", "Pause", "M7 4v12M13 4v12"),
            action("detach", "Detach", "M10 3H3v14h14v-7M9 11l8-8m-5 0h5v5"),
            action("split", "Split pane", "M2 3h16v14H2zM10 3v14"),
            action("zoom", "Zoom", "M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"),
            action("close", "Close pane", "M5 5l10 10M15 5 5 15"),
          ),
        ),
      ),
      h.div.class("pg-caption").children(
        h.span.class("pg-live").attr("role", "status"),
        h.a.attr("href", "/embed").children("Open shell ↗"),
      ),
    );
  },
});
