/**
 * The tour's stage: the layouts (wide and narrow), the clients, the hosts and
 * the connections between them, each a view of one script frame
 * (src/components/tour/script.ts).
 */
import type { View as UiView } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import type { ClientId, Frame, NodeId, Pane, Status, View } from "../../components/tour/script.ts";
import { statusWord } from "../../lib/vocabulary.ts";
import { Wordmark } from "../wordmark.ts";

type Point = readonly [number, number];
type Curve = readonly [Point, Point, Point, Point];
type Box = readonly [number, number, number, number];
type EdgeId = ClientId | "devbox";
type Layout = {
  width: number;
  height: number;
  nodes: Record<NodeId, Box | null>;
  edges: Record<EdgeId, Curve | null>;
  /** Transport label positions where the curve midpoint would be hidden. */
  labels?: Partial<Record<EdgeId, Point>>;
};

// Coordinates are stage units; CSS maps one unit to `--u` pixels so the whole
// stage scales with its container. Each curve runs from the client to its host.
const WIDE: Layout = {
  width: 880,
  height: 480,
  nodes: {
    terminal: [24, 24, 340, 196],
    desktop: [24, 244, 404, 212],
    server: [492, 184, 176, 148],
    devbox: [492, 24, 176, 96],
    phone: [712, 92, 144, 296],
  },
  edges: {
    terminal: [[364, 150], [430, 150], [430, 236], [492, 236]],
    desktop: [[428, 350], [464, 350], [464, 280], [492, 280]],
    phone: [[712, 240], [690, 240], [690, 258], [668, 258]],
    devbox: [[364, 72], [428, 72], [428, 72], [492, 72]],
  },
};

const NARROW: Layout = {
  width: 360,
  height: 540,
  nodes: {
    terminal: [12, 12, 336, 176],
    desktop: null,
    server: [12, 224, 172, 128],
    devbox: [12, 376, 172, 84],
    phone: [196, 224, 152, 300],
  },
  edges: {
    terminal: [[98, 188], [98, 204], [98, 208], [98, 224]],
    desktop: null,
    phone: [[196, 312], [190, 312], [190, 288], [184, 288]],
    devbox: [[16, 188], [2, 260], [2, 418], [12, 418]],
  },
  labels: { devbox: [44, 210], terminal: [130, 210] },
};

const TRANSPORT: Record<EdgeId, string> = {
  terminal: "local socket",
  desktop: "local socket",
  phone: "QUIC",
  devbox: "QUIC",
};

// Status marks are vector shapes on the 16 grid, the same geometry as phux-web's
// badges (Paper Mono has no ✕, ◆ or ◐). Shape carries the state; colour repeats it.
const stroke = { fill: "none", stroke: "currentColor", "stroke-width": "1.4", "stroke-linecap": "round" } as const;

function Mark<M>(h: Html.H<M>, status: Status) {
  switch (status) {
    case "needs_you":
      return [h.circle.attrs({ cx: "8", cy: "8", r: "4.5", fill: "currentColor" })];
    case "failed":
      return [h.path.attrs({ d: "M4.75 4.75l6.5 6.5M11.25 4.75l-6.5 6.5", ...stroke })];
    case "done":
      return [h.path.attrs({ d: "M8 2.75L13.25 8 8 13.25 2.75 8z", fill: "currentColor" })];
    case "working":
      return [
        h.circle.attrs({ cx: "8", cy: "8", r: "4.3", ...stroke }),
        h.path.attrs({ d: "M8 3.7a4.3 4.3 0 0 0 0 8.6z", fill: "currentColor" }),
      ];
    case "idle":
      return [h.circle.attrs({ cx: "8", cy: "8", r: "4.3", ...stroke })];
  }
}

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function cubic([p0, c1, c2, p3]: Curve, t: number): Point {
  const u = 1 - t;
  const a = u * u * u,
    b = 3 * u * u * t,
    c = 3 * u * t * t,
    d = t * t * t;
  return [a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0], a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1]];
}

function edgeView(frame: Frame, edge: EdgeId): View {
  if (edge === "devbox") return frame.remote ? "attached" : "off";
  if (edge === "terminal" && frame.remote) return "detached";
  return frame.views[edge];
}

const point = (value: Point) => `${value[0]},${value[1]}`;

// Lines render beneath the nodes and signals above them, so each layout draws twice.
function Edges<M>(h: Html.H<M>, layout: Layout, frame: Frame, className: string, signals = false) {
  const edges = (Object.keys(TRANSPORT) as EdgeId[]).filter((edge) => layout.edges[edge]);
  return h.svg
    .class(`tour-edges ${className}`)
    .attr("viewBox", `0 0 ${layout.width} ${layout.height}`)
    .children(
      !signals &&
        edges.map((edge) => {
          const curve = layout.edges[edge]!;
          const [p0, c1, c2, p3] = curve;
          const [mx, my] = layout.labels?.[edge] ?? cubic(curve, 0.5);
          return h.g
            .key(edge)
            .class("tour-edge")
            .attrs({ "data-edge": edge, "data-view": edgeView(frame, edge) })
            .children(
              h.path.attr("d", `M${point(p0)} C${point(c1)} ${point(c2)} ${point(p3)}`),
              h.svgText.attrs({ x: String(mx), y: String(my - 6) }).children(TRANSPORT[edge]),
            );
        }),
      signals &&
        frame.signals.map((signal, index) => {
          const edge: EdgeId =
            signal.from === "devbox" || signal.to === "devbox"
              ? "devbox"
              : ((signal.from === "server" ? signal.to : signal.from) as ClientId);
          const curve = layout.edges[edge];
          if (!curve) return null;
          // Minimum-jerk travel; curves run client → host.
          const t = signal.progress;
          const eased = t * t * t * (t * (t * 6 - 15) + 10);
          const forward = signal.from === (edge === "devbox" ? "terminal" : edge);
          const [x, y] = cubic(curve, forward ? eased : 1 - eased);
          const fade = Math.min(1, (1 - t) * 4);
          return h.g
            .key(String(index))
            .class("tour-signal")
            .style({ opacity: String(fade) })
            .children(
              h.circle.class("tour-signal-halo").attrs({ cx: String(x), cy: String(y), r: "7" }),
              h.circle.attrs({ cx: String(x), cy: String(y), r: "3.5" }),
              h.svgText.attrs({ x: String(x), y: String(y - 11) }).children(signal.label),
            );
        }),
    );
}

function Badge<M>(h: Html.H<M>, status: Status) {
  return h.span
    .class(`tour-badge is-${status}`)
    .attr("title", statusWord(status))
    .children(
      h.svg
        .attrs({ viewBox: "0 0 16 16", "aria-hidden": "true" })
        .attr("focusable" as "fill", "false")
        .children(Mark(h, status)),
    );
}

const caret = <M>(h: Html.H<M>) => h.b.class("tour-caret");

function Lines<M>(h: Html.H<M>, pane: Pane, prompt = false) {
  const lines = pane.lines.slice(-7);
  const typing = lines.at(-1)?.typing;
  return h.div
    .class("tour-lines")
    .children(
      lines.map((line, index) =>
        h.span
          .key(String(index))
          .class(line.tone ? `is-${line.tone}` : undefined)
          .children(line.text, line.typing && caret(h)),
      ),
      prompt && !typing && h.span.key("prompt").class("is-cmd").children("studio > ", caret(h)),
    );
}

function boxStyle(id: NodeId) {
  const wide = WIDE.nodes[id]!;
  const narrow = NARROW.nodes[id] ?? wide;
  const style: Record<`--${string}`, string> = {};
  ["x", "y", "w", "h"].forEach((key, index) => {
    style[`--${key}`] = String(wide[index]!);
    style[`--n${key}`] = String(narrow[index]!);
  });
  return style;
}

function Node<M>(h: Html.H<M>, id: NodeId, className: string, view: View | undefined) {
  return h.div
    .class(`tour-node ${className}${NARROW.nodes[id] ? "" : " is-wide-only"}`)
    .style(boxStyle(id))
    .attr("data-view", view);
}

function Chrome<M, C extends UiView.Children<M> = []>(h: Html.H<M>, title: string, extra?: C) {
  return h.div
    .class("tour-chrome")
    .children(
      h.span.class("tour-lights").children(h.i, h.i, h.i),
      h.span.class("tour-chrome-title").children(title),
    )
    .children(extra ?? []);
}

function PaneTabs<M>(h: Html.H<M>, items: ReadonlyArray<readonly [string, string, Status]>, active?: string) {
  return h.div
    .class("tour-tabs")
    .children(
      items.map(([id, name, status]) =>
        h.span
          .key(id)
          .class(id === active ? "is-active" : undefined)
          .children(`${id} ${name} `, Badge(h, status)),
      ),
    );
}

function Terminal<M>(h: Html.H<M>, frame: Frame) {
  const attached = frame.views.terminal === "attached";
  const title = !attached ? "zsh — studio" : frame.remote ? "phux — me@devbox" : "phux attach api";
  const pane = !attached ? frame.panes.shell : frame.panes[frame.remote ? "train" : frame.focus];
  const tabs: Array<[string, string, Status]> = frame.remote
    ? [["@2", "train", frame.panes.train.status]]
    : [
        ["@3", "build", frame.panes.build.status],
        ["@7", "claude", frame.panes.claude.status],
      ];
  return Node(h, "terminal", "tour-window tour-terminal", frame.views.terminal).children(
    Chrome(h, title),
    h.div.class("tour-body").children(Lines(h, pane, !attached)),
    attached &&
      h.div
        .class("tour-tmux")
        .children(
          h.span.class("tour-session").children(frame.remote ? "devbox" : "api"),
          PaneTabs(h, tabs, frame.remote ? "@2" : frame.focus === "build" ? "@3" : "@7"),
        ),
  );
}

function Desktop<M>(h: Html.H<M>, frame: Frame) {
  const view = frame.views.desktop;
  return Node(h, "desktop", "tour-window tour-desktop", view).children(
    Chrome(h, "Phux Rune — api", [
      h.span
        .class(`tour-bell${frame.notice ? " is-ringing" : ""}`)
        .attr("aria-hidden", "true")
        .children(
          h.svg
            .attr("viewBox", "0 0 16 16")
            .children(h.path.attr("d", "M8 2a4 4 0 0 0-4 4v3L2.5 11.5h11L12 9V6a4 4 0 0 0-4-4Zm-1.6 11a1.6 1.6 0 0 0 3.2 0")),
          frame.notice && h.em.children("1"),
        ),
    ]),
    h.div
      .class("tour-split")
      .children(
        (["build", "claude"] as const).map((id) =>
          h.div
            .key(id)
            .class("tour-split-pane")
            .children(
              PaneTabs(h, [[id === "build" ? "@3" : "@7", id, frame.panes[id].status]]),
              h.div.class("tour-body").children(Lines(h, frame.panes[id])),
            ),
        ),
      ),
    frame.notice && view === "attached" && h.div.class("tour-toast").children(Badge(h, "needs_you"), ` ${frame.notice}`),
    view !== "attached" &&
      h.div
        .class("tour-veil")
        .children(
          view === "off" ? "Opening Phux Rune…" : ["Window closed", h.small.children("the terminals keep running")],
        ),
  );
}

const PHONE_KEYS = ["esc", "tab", "ctrl", "y", "n"];

function Phone<M>(h: Html.H<M>, frame: Frame) {
  const view = frame.views.phone;
  const id = frame.focus === "build" ? "build" : "claude";
  const pane = frame.panes[id];
  return Node(h, "phone", "tour-phone", view).children(
    h.div
      .class("tour-phone-screen")
      .children(
        h.div.class("tour-phone-status").children(h.span.children("9:41"), h.i, h.span.children("QUIC")),
        view === "attached"
          ? [
              h.div
                .class("tour-phone-head")
                .children(h.span.children("api"), h.span.children(`${id === "build" ? "@3" : "@7"} ${id} `, Badge(h, pane.status))),
              pane.status === "needs_you" && h.div.class("tour-phone-alert").children(capitalized(statusWord("needs_you"))),
              h.div.class("tour-body").children(Lines(h, pane)),
              h.div
                .class("tour-phone-keys")
                .children(
                  PHONE_KEYS.map((key) => {
                    const tapped = frame.tap?.key === key;
                    return h.span
                      .key(key)
                      .class(tapped ? "is-tapped" : undefined)
                      .style(tapped ? { "--tap": String(frame.tap!.progress) } : {})
                      .children(key);
                  }),
                ),
            ]
          : h.div.class("tour-phone-idle").children(h.b.children(Wordmark(h)), h.span.children("studio · paired")),
      ),
  );
}

function Host<M>(h: Html.H<M>, frame: Frame, id: "server" | "devbox") {
  const local = id === "server";
  const rows: Array<[string, string, Status]> = local
    ? [
        ["@3", "build", frame.panes.build.status],
        ["@7", "claude", frame.panes.claude.status],
      ]
    : [["@2", "train", frame.panes.train.status]];
  const views = local
    ? (["terminal", "desktop", "phone"] as const).filter((client) => edgeView(frame, client) === "attached").length
    : 1;
  return Node(h, id, `tour-host tour-${id}`, local || frame.remote ? "attached" : "off").children(
    h.div
      .class("tour-host-head")
      .children(h.span.class("tour-host-dot"), "phux server", h.span.class("tour-host-name").children(local ? "studio" : "devbox")),
    h.ul.children(rows.map(([ref, name, status]) => h.li.key(ref).children(h.span.children(ref), ` ${name} `, Badge(h, status)))),
    local && h.div.class("tour-host-log").children(frame.log || `${views} ${views === 1 ? "view" : "views"} attached`),
  );
}

// Quiet context, not extra actors in the story. These hosts never claim live status.
function DistantHosts<M>(h: Html.H<M>) {
  return h.div
    .class("tour-distance")
    .attr("aria-hidden", "true")
    .children(
      h.svg
        .attrs({ viewBox: "0 0 880 480", preserveAspectRatio: "none" })
        .children(
          h.path.attr(
            "d",
            "M580 240 C750 240 580 42 770 42 M580 240 C660 240 640 440 770 440 M580 240 C480 240 560 410 470 410",
          ),
        ),
      ["relay / iad", "runner / fra", "lab / sea"].map((host, index) =>
        h.div.key(host).class(`tour-distant-host is-${index}`).children(h.span.children(host), h.i, h.i, h.i),
      ),
    );
}


/** The whole stage for one frame: lines beneath the nodes, signals above them. */
export function TourStage<M>(h: Html.H<M>, frame: Frame) {
  return h.div
    .class("tour-stage")
    .attr("aria-hidden", "true")
    .children(
      DistantHosts(h),
      Edges(h, WIDE, frame, "is-wide"),
      Edges(h, NARROW, frame, "is-narrow"),
      Host(h, frame, "server"),
      Host(h, frame, "devbox"),
      Terminal(h, frame),
      Desktop(h, frame),
      Phone(h, frame),
      Edges(h, WIDE, frame, "is-wide", true),
      Edges(h, NARROW, frame, "is-narrow", true),
    );
}
