import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { PlaygroundRuntime } from "./browser";
import { programs } from "./scenario";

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
    const targets = () => programs.map((_, i) =>
      h.button.key(String(i)).attrs({ type: "button", "data-target": String(i+1) }));
    return h.div.id("live-workspace").class("pg-stage").attrs({ role: "region", tabindex:"-1", "aria-label": "Local PHUX workspace" }).onMount(PlaygroundRuntime({})).children(
      h.div.class("pg-window").children(
        h.div.class("pg-sidebar").children(
          h.strong.children("This browser"),
          h.div.class("pg-group").children(h.span.children("intake"), action("split","Add pane","M4 10h12M10 4v12")),
          h.div.class("pg-tabs").children(h.strong.class("pg-current"), targets()),
          h.button.attrs({ type:"button", "data-action":"below" }).children("+  Pane"),
        ),
        h.div.class("pg-title").children(
          h.strong.class("pg-brand").children("phux"), h.span.class("pg-session"),
          h.button.class("pg-panel").attrs({ type:"button", "aria-label":"Toggle sidebar" }).children(icon("M2 3h16v14H2zM8 3v14")),
          h.button.class("pg-back").attrs({ type:"button", "aria-label":"Back to desktop" }).children(icon("M12 5l-5 5 5 5")),
          h.div.class("pg-native-title").children(h.strong.class("pg-current"), h.span.class("pg-detail")),
          h.button.class("pg-more").attrs({ type:"button", "aria-label":"Pane controls" }).children(icon("M4 10h.5M10 10h.5M16 10h.5")),
        ),
        h.div.class("pg-pills").children(targets(), action("split","Add phone pane","M5 10h10M10 5v10")),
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
          programs.map((_, index) =>
            h.button.key(String(index)).class("pg-pane").attrs({ type: "button", hidden: "" }).children(
              h.canvas.attr("aria-hidden", "true"),
              h.span.class("pg-name").attr("title", "Drag to move · double-click to zoom"),
              h.span.class("pg-monitor"),
              h.span.class("pg-error").attr("role", "status"),
            ),
          ),
          h.div.class("pg-pane-tools").children(
            action("split", "Split focused pane right", "M2 3h16v14H2zM10 3v14"),
            action("zoom", "Toggle focused pane zoom", "M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"),
            action("close", "Close focused pane", "M5 5l10 10M15 5 5 15"),
          ),
          [1,2,3].map(id => h.div.key(`bar-${id}`).class("pg-divider").attrs({
            hidden: "", role: "separator", tabindex: "0", "aria-label": `Resize panes ${id}`,
          })),
        ),
        h.div.class("pg-bar").children(
          h.form.class("pg-line").children(
            h.label.attr("for", "wave").children("❯"),
            h.input.attrs({ id: "wave", value: programs[0]!, maxlength: "200", "aria-label": "Pane program or JavaScript expression",
              spellcheck: "false", autocapitalize: "off", autocomplete: "off" }),
            h.input.attrs({ id: "phux-command", maxlength: "200", "aria-label": "Local PHUX command", placeholder: "phux ls",
              spellcheck: "false", autocapitalize: "off", autocomplete: "off" }),
            h.select.attrs({ "aria-label": "Choose a program", title: "Choose a program" }).children(
              ["Orbit", "Registry", "Fern", "Wave"].map((name, i) => h.option.key(name).attr("value", programs[i]!).children(name)),
              h.option.attr("value", "custom").children("custom"),
            ),
            h.button.attrs({ type: "submit", "aria-label": "Run", title: "Run" }).children(icon("M17 4v8H3m5-5-5 5 5 5")),
          ),
          h.div.class("pg-actions").children(
            action("pause", "Pause", "M7 4v12M13 4v12"),
            action("detach", "Detach", "M10 3H3v14h14v-7M9 11l8-8m-5 0h5v5"),
            action("split", "Split right", "M2 3h16v14H2zM10 3v14"),
            action("below", "Split down", "M2 3h16v14H2zM2 10h16"),
            action("swap", "Swap panes", "M3 6h14l-4-4m4 12H3l4 4"),
            action("zoom", "Zoom", "M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"),
            action("close", "Close pane", "M5 5l10 10M15 5 5 15"),
          ),
        ),
        h.div.class("pg-output").attr("role", "status"),
      ),
      h.div.class("pg-metal").attr("aria-hidden", "true"),
      h.div.class("pg-caption").children(
        h.span.class("pg-live").attr("role", "status"),
        h.div.class("pg-views").children(
          ["Browser", "Desktop", "Phone", "Terminal"].map(view =>
            h.button.key(view).attrs({ type: "button", "data-mode": view.toLowerCase() }).children(view)),
        ),
        h.a.attr("href", "/embed").children("Open shell ↗"),
      ),
      h.p.class("pg-hint").children("Drag a pane to move it. Scroll to follow the session ↓"),
    );
  },
});
