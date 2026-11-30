/**
 * The explainer's stage: an SVG of the actors, the wires between them and the
 * signal in flight, drawn from the scenario clock (scenarios.ts). A pure view
 * function of `h`, so the server draws the first frame and the island
 * (src/ui/islands/motion/phux-explainer.ts) redraws it on every tick or scrub.
 * Motion is the clock, never a CSS or spring animation: one time always draws
 * one frame, which is what makes the timeline scrubbable.
 */
import type { Html } from "@effect/ui/html";
import {
  BEAT_SECONDS,
  beatAt,
  signalProgress,
  type Beat,
  type NodeId,
  type Scenario,
} from "./scenarios.ts";

type Point = [number, number];
type Layout = Record<NodeId, Point>;
type Actor = { id: NodeId; name: string; sub: string };
type Route = { start: Point; control: Point; end: Point; path: string };

const DESKTOP: Layout = {
  client: [125, 160],
  server: [440, 160],
  terminal: [740, 160],
  agent: [125, 350],
  remote: [740, 350],
};
const MOBILE: Layout = {
  client: [160, 90],
  server: [160, 225],
  terminal: [160, 360],
  agent: [160, 505],
  remote: [160, 505],
};

/** Where a wire from `center` toward `toward` meets the card's edge. */
export function port(center: Point, toward: Point): Point {
  const dx = toward[0] - center[0];
  const dy = toward[1] - center[1];
  const ratio = Math.min(99 / Math.abs(dx), 38 / Math.abs(dy));
  return [center[0] + dx * ratio, center[1] + dy * ratio];
}

/** A point on the quadratic curve from `start` to `end` at `progress` (0–1). */
export function curvePoint(start: Point, control: Point, end: Point, progress: number): Point {
  const rest = 1 - progress;
  return [
    rest * rest * start[0] + 2 * rest * progress * control[0] + progress * progress * end[0],
    rest * rest * start[1] + 2 * rest * progress * control[1] + progress * progress * end[1],
  ];
}

function link(layout: Layout, from: NodeId, to: NodeId, compact: boolean): Route {
  const a = layout[from];
  const b = layout[to];
  const control: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (compact && Math.abs(a[1] - b[1]) > 200) control[0] = -100;
  const start = port(a, control);
  const end = port(b, control);
  return { start, control, end, path: `M${start} Q${control} ${end}` };
}

const EXTRA_ACTORS: Record<string, Actor[]> = {
  continuity: [],
  wire: [],
  agents: [{ id: "agent", name: "Agent / bot", sub: "CLI / MCP / protocol" }],
  federation: [{ id: "remote", name: "Remote machine", sub: "its server, its programs" }],
};

function actorLabels(client: string, technical: boolean, scenario: Scenario): Actor[] {
  return [
    { id: "client", name: client, sub: technical ? "render + input" : "your view" },
    {
      id: "server",
      name: scenario.id === "federation" ? "phux hub" : "phux server",
      sub: "background runtime",
    },
    {
      id: "terminal",
      name: technical ? "PTY + libghostty" : "Your terminal",
      sub: "shell / editor / build",
    },
    ...EXTRA_ACTORS[scenario.id]!,
  ];
}

function composition(compact: boolean, actorCount: number) {
  if (!compact)
    return {
      layout: DESKTOP,
      viewBox: actorCount > 3 ? "0 0 870 420" : "0 0 870 270",
      className: "motion-diagram wide",
    };
  const height = actorCount > 3 ? 580 : 435;
  return { layout: MOBILE, viewBox: `0 0 320 ${height}`, className: "motion-diagram compact" };
}

function activeRoute(layout: Layout, beat: Beat, compact: boolean) {
  if (!beat.from || !beat.to) return null;
  return link(layout, beat.from, beat.to, compact);
}

function signal<M>(h: Html.H<M>, route: Route, age: number, label: string, reduced: boolean) {
  const wire = h.path.attrs({ d: route.path, class: "active-wire" });
  if (reduced) return wire;
  const progress = signalProgress(age);
  const [x, y] = curvePoint(route.start, route.control, route.end, progress);
  const [trailX, trailY] = curvePoint(route.start, route.control, route.end, Math.max(0, progress - 0.12));
  const arrival = Math.min(1, Math.max(0, (age - 1.65) / 0.85));
  return h.g.children(
    wire,
    h.g.class("signal-packet").children(
      h.line.attrs({
        x1: String(trailX),
        y1: String(trailY),
        x2: String(x),
        y2: String(y),
        class: "packet-trail",
      }),
      h.circle.attrs({ cx: String(x), cy: String(y), r: "13", class: "packet-halo" }),
      h.circle.attrs({ cx: String(x), cy: String(y), r: "5" }),
      h.svgText
        .attrs({ x: String(x), y: String(y - 20), "text-anchor": "middle", class: "packet-label" })
        .children(label),
    ),
    progress === 1 &&
      h.circle.attrs({
        cx: String(route.end[0]),
        cy: String(route.end[1]),
        r: String(6 + 24 * arrival),
        opacity: String(1 - arrival),
        class: "arrival-ring",
      }),
  );
}

function stageNode<M>(h: Html.H<M>, actor: Actor, position: Point, landed: boolean, detached: boolean) {
  return h.g
    .key(actor.id)
    .attrs({
      transform: `translate(${position})`,
      class: ["stage-node", landed && "landed", detached && "detached"].filter(Boolean).join(" "),
    })
    .children(
      h.rect.attrs({ x: "-99", y: "-38", width: "198", height: "76", rx: "8" }),
      h.circle.attrs({ cx: "-80", cy: "-19", r: "3", class: "node-port" }),
      h.svgText.attrs({ "text-anchor": "middle", y: "0", class: "node-name" }).children(actor.name),
      h.svgText
        .attrs({ "text-anchor": "middle", y: "23", class: "node-sub" })
        .children(detached ? "view disconnected" : actor.sub),
    );
}

function idleLinks<M>(h: Html.H<M>, actors: Actor[], layout: Layout, compact: boolean) {
  return h.g.class("quiet-wires").children(
    actors.slice(1).map((actor) =>
      h.path
        .key(actor.id)
        .attr("d", link(layout, "server", actor.id === "server" ? "client" : actor.id, compact).path),
    ),
  );
}

function hostBoundary<M>(h: Html.H<M>, compact: boolean) {
  const box = compact
    ? { x: 40, y: 164, width: 240, height: 246, labelX: 62, labelY: 180 }
    : { x: 315, y: 80, width: 530, height: 155, labelX: 330, labelY: 102 };
  return h.g.children(
    h.rect.attrs({
      x: String(box.x),
      y: String(box.y),
      width: String(box.width),
      height: String(box.height),
      rx: "12",
      class: "host-boundary",
    }),
    h.svgText
      .attrs({ x: String(box.labelX), y: String(box.labelY), class: "host-label" })
      .children("HOST MACHINE / WORK STAYS HERE"),
  );
}

export type DiagramOptions = {
  readonly scenario: Scenario;
  readonly time: number;
  readonly client: string;
  readonly technical: boolean;
  readonly reduced: boolean;
  readonly compact?: boolean;
};

/** One frame of the stage at `time`: the wide layout, or the stacked one for narrow screens. */
export function Diagram<M>(h: Html.H<M>, options: DiagramOptions) {
  const { scenario, time, client, technical, reduced, compact = false } = options;
  const active = beatAt(scenario, time);
  const beat = scenario.beats[active]!;
  const age = time - active * BEAT_SECONDS;
  const progress = signalProgress(age);
  const actors = actorLabels(client, technical, scenario);
  const { layout, viewBox, className } = composition(compact, actors.length);
  const route = activeRoute(layout, beat, compact);
  return h.svg
    .attrs({ viewBox, role: "img", "aria-label": `${beat.title}. ${beat.text}`, class: className })
    .children(
      h.svgText
        .attrs({ x: compact ? "24" : "30", y: "30", class: "stage-heading" })
        .children(technical ? "CONTROL / OUTPUT" : "FOLLOW THE WORK"),
      h.svgText.attrs({ x: "24", y: "46", class: "signal-legend" }).children(beat.signal),
      hostBoundary(h, compact),
      idleLinks(h, actors, layout, compact),
      actors.map((actor) =>
        stageNode(
          h,
          actor,
          layout[actor.id],
          actor.id === beat.to && progress >= 0.98,
          actor.id === "client" && Boolean(beat.detached),
        ),
      ),
      route && signal(h, route, age, beat.signal ?? "", reduced),
    );
}
