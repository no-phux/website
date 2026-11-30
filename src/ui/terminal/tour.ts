/**
 * The landing tour: a scripted illustration of one workspace shared by a
 * terminal, the desktop app and a phone (src/components/tour/script.ts holds
 * the story; every frame is a pure function of chapter and time).
 *
 * The server renders the first chapter's settled frame, which is also what
 * a visitor who prefers reduced motion keeps. In the browser the tour plays
 * while it is on screen, not paused, not reduced, and not suspended by the
 * live demo dialog.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import { CHAPTERS, advanceTour, frameAt } from "../../components/tour/script.ts";
import { engineMount } from "../engine.ts";
import { TourStage } from "./tour-scene.ts";
import "./Tour.css";

const SUMMARIES = [
  "Attach from any client. The same terminals, the same output.",
  "See which agent needs you, wherever you are working.",
  "Close a client. The server keeps the terminals running.",
  "Reach another machine without moving your workspace.",
];

/** Reports whether the tour is on screen, so it plays only while someone can see it. */
export const WatchVisibility = engineMount("WatchVisibility", { args: {} }, {
  acquire: (node: HTMLElement, _args, emit: (visible: boolean) => void) => {
    const observer = new IntersectionObserver(([entry]) => emit(Boolean(entry?.isIntersecting)));
    observer.observe(node);
    return observer;
  },
  release: (observer) => observer.disconnect(),
});

export const TourProps = Schema.Struct({
  /** The live demo is open: the illustration holds still behind it. */
  suspended: Schema.Boolean,
});
export type TourProps = typeof TourProps.Type;

const TourModel = Schema.Struct({
  chapter: Schema.Number,
  time: Schema.Number,
  /** Showing the chapter's final state (time = Infinity in script.ts): the server render and reduced motion. */
  settled: Schema.Boolean,
  pace: Schema.Literals(["quick", "walkthrough"]),
  playing: Schema.Boolean,
  /** Start still, including before the browser reports the preference. */
  reduced: Schema.Boolean,
  visible: Schema.Boolean,
  /** The browser has taken over from the server render. */
  started: Schema.Boolean,
});
type TourModel = typeof TourModel.Type;

const TourMessage = UiSchema.TaggedEnum({
  ChangedReducedMotion: { reduced: Schema.Boolean },
  ChangedVisibility: { visible: Schema.Boolean },
  TickedFrame: { delta: Schema.Number },
  ClickedChapter: { index: Schema.Number },
  ClickedPlayToggle: {},
  ShowedDemoIntent: {},
});

export const TourEvents = UiSchema.TaggedEnum({
  /** The visitor pointed at or focused the demo entry: load the terminal client ahead of a click. */
  ShowedDemoIntent: {},
});

const isPlaying = (model: TourModel, suspended: boolean) => model.playing && !model.reduced && model.visible && !suspended;

export const Tour = Html.component({
  name: "Tour",
  props: TourProps,
  model: TourModel,
  message: TourMessage,
  events: TourEvents,
}).make({
  init: () => ({
    chapter: 0,
    time: 0,
    settled: true,
    pace: "quick" as const,
    playing: true,
    reduced: true,
    visible: false,
    started: false,
  }),
  update: {
    ChangedReducedMotion: ($, { reduced }) => $.evolve({ reduced, settled: reduced, time: 0, started: true }),
    ChangedVisibility: ($, { visible }) => $.evolve({ visible }),
    TickedFrame: ($, { delta }) => {
      // Hidden-tab time is not story time; resume where the viewer left off.
      const next = advanceTour({ chapter: $.model.chapter, time: $.model.time, pace: $.model.pace }, Math.min(delta / 1000, 0.1));
      return $.evolve({ chapter: next.chapter, time: next.time, pace: next.pace });
    },
    ClickedChapter: ($, { index }) =>
      $.evolve({ chapter: index, time: 0, settled: $.model.reduced, pace: "walkthrough", playing: true }),
    ClickedPlayToggle: ($) => $.evolve({ playing: (playing) => !playing }),
    ShowedDemoIntent: ($) => $.emit(TourEvents.ShowedDemoIntent()),
  },
  view: (h, model) => {
    const chapter = CHAPTERS[model.chapter]!;
    const time = model.settled ? Infinity : model.time;
    const frame = frameAt(model.chapter, time);
    const progress = Math.min(1, time / chapter.seconds);
    const playing = model.playing && !model.reduced;
    return h.div
      .class("tour")
      .attrs({
        "data-pace": model.pace,
        "data-chapter": chapter.id,
        "data-playing": String(isPlaying(model, h.props.suspended)),
        "data-started": model.started ? "" : undefined,
      })
      .onMount(WatchVisibility({}).pipe(Mount.map((visible) => TourMessage.ChangedVisibility({ visible }))))
      .children(
        h.div
          .class("tour-frame terminal-surface")
          .children(
            h.div
              .class("tour-canvas")
              .on("mouseenter", TourMessage.ShowedDemoIntent())
              .children(
                TourStage(h, frame),
                h.a
                  .class("tour-entry")
                  .attrs({ href: "/embed", "data-demo-launch": "", "aria-label": "Open demo" })
                  .on("focus", TourMessage.ShowedDemoIntent())
                  .children(h.span.class("tour-open").children("Open demo")),
              ),
            h.p.class("tour-summary").children(SUMMARIES[model.chapter]),
            h.div
              .class("tour-controls")
              .children(
                h.div
                  .class("tour-chapters")
                  .attrs({ role: "group", "aria-label": "Tour chapters" })
                  .children(
                    CHAPTERS.map((item, index) =>
                      h.button
                        .key(item.id)
                        .attrs({ type: "button", "aria-pressed": String(index === model.chapter) })
                        .style({ "--progress": String(index === model.chapter ? progress : 0) })
                        .on("click", TourMessage.ClickedChapter({ index }))
                        .children(h.span.children(`0${index + 1}`), ` ${item.label}`),
                    ),
                  ),
                !model.reduced &&
                  h.button
                    .class("tour-play")
                    .attrs({ type: "button", "aria-label": playing ? "Pause tour" : "Play tour" })
                    .on("click", TourMessage.ClickedPlayToggle())
                    .children(
                      h.svg
                        .attrs({ viewBox: "0 0 16 16", "aria-hidden": "true" })
                        .children(h.path.attr("d", model.playing ? "M5 3h2v10H5zM9 3h2v10H9z" : "M5 3l8 5-8 5z")),
                    ),
              ),
          ),
      );
  },
  subscriptions: ({ model, props }) => [
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reduced) => TourMessage.ChangedReducedMotion({ reduced })),
    isPlaying(model, props.suspended) && HtmlSubscription.onAnimationFrame((delta) => TourMessage.TickedFrame({ delta })),
  ],
});
