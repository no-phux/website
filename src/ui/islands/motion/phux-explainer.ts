/**
 * "Follow the work" on /more: four scenarios, each four beats on a scrubbable
 * clock, drawn by the stage (src/components/motion/diagram.ts). The server
 * renders the first frame, so the story, its steps and the docs link read
 * without JavaScript; the island hydrates when the section nears the viewport.
 *
 * Nothing moves on its own. The clock runs only after Play, and only while
 * the stage is on screen, the tab is visible and the visitor has not asked
 * for reduced motion; it starts still, as the server drew it, until the
 * browser reports that preference. Hidden-tab time is not story time.
 * Closing the film pauses it.
 */
import { UiSchema } from "@effect/ui";
import { Mount } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Schema } from "effect";
import { Diagram } from "../../../components/motion/diagram.ts";
import { BEAT_SECONDS, CLIENTS, SCENARIOS, beatAt, duration } from "../../../components/motion/scenarios.ts";
import { docsHref } from "../../../lib/site.ts";
import { engineMount } from "../../engine.ts";

/** The longest frame the clock takes: a stalled frame never jumps the story. */
const MAX_FRAME_MS = 100;

export const PhuxExplainerProps = Schema.Struct({});
export type PhuxExplainerProps = typeof PhuxExplainerProps.Type;

const PhuxExplainerModel = Schema.Struct({
  selected: Schema.Number,
  technical: Schema.Boolean,
  client: Schema.String,
  time: Schema.Number,
  playing: Schema.Boolean,
  reduced: Schema.Boolean,
  stageVisible: Schema.Boolean,
  tabVisible: Schema.Boolean,
  filmOpen: Schema.Boolean,
});
type PhuxExplainerModel = typeof PhuxExplainerModel.Type;

const PhuxExplainerMessage = UiSchema.TaggedEnum({
  ClickedScenario: { index: Schema.Number },
  ClickedProtocolDetail: {},
  SelectedClient: { value: Schema.String },
  ClickedPlay: {},
  ScrubbedTimeline: { value: Schema.Number },
  ClickedStep: { index: Schema.Number },
  ToggledFilm: { open: Schema.Boolean },
  ChangedReducedMotion: { reduced: Schema.Boolean },
  ChangedStageVisibility: { visible: Schema.Boolean },
  ChangedTabVisibility: { visible: Schema.Boolean },
  TickedFrame: { delta: Schema.Number },
});

/** Reports whether the stage is on screen, so the clock sleeps while it is not. */
const ObserveStage = engineMount(
  "ObserveStage",
  { args: {} },
  {
    acquire: (stage: HTMLElement, _args, emit: (visible: boolean) => void) => {
      const observer = new IntersectionObserver(([entry]) => emit(Boolean(entry?.isIntersecting)));
      observer.observe(stage);
      return observer;
    },
    release: (observer) => observer.disconnect(),
  },
);

/** Pauses the architecture film when its disclosure closes. */
const PauseFilm = engineMount(
  "PauseFilm",
  { args: { open: Schema.Boolean } },
  {
    acquire: (video: HTMLVideoElement) => video,
    update: (video, { open }) => {
      if (!open) video.pause();
    },
    release: () => {},
  },
);

const scenarioOf = (model: PhuxExplainerModel) => SCENARIOS[model.selected] ?? SCENARIOS[0]!;

/** Moving the clock by hand stops playback, as a scrub or a step pick does. */
const seek = (time: number) => ({ time, playing: false });

const PhuxExplainerDef = Html.component({
  name: "PhuxExplainer",
  props: PhuxExplainerProps,
  model: PhuxExplainerModel,
  message: PhuxExplainerMessage,
});

const heading = PhuxExplainerDef.fragment((h) =>
  h.header
    .class("explainer-heading")
    .children(
      h.div.children(
        h.p.class("explainer-kicker").children("A runtime, not just a window."),
        h.h2.id("explainer-title").children("Follow the work."),
      ),
      h.p.children(
        "Switch the scenario. Follow a signal. See what stays running when everything around it changes.",
      ),
    ),
);

const scenarioPicker = PhuxExplainerDef.fragment((h, model: PhuxExplainerModel) =>
  h.div
    .class("scenario-picker")
    .attrs({ role: "group", "aria-label": "Choose a scenario" })
    .children(
      SCENARIOS.map((item, index) =>
        h.button
          .key(item.id)
          .attrs({ type: "button", "aria-pressed": String(model.selected === index) })
          .on("click", PhuxExplainerMessage.ClickedScenario({ index }))
          .children(h.span.children(`0${index + 1}`), item.label),
      ),
    ),
);

const stage = PhuxExplainerDef.fragment((h, model: PhuxExplainerModel) => {
  const scenario = scenarioOf(model);
  const active = beatAt(scenario, model.time);
  const beat = scenario.beats[active]!;
  const frame = {
    scenario,
    time: model.time,
    client: model.client,
    technical: model.technical,
    reduced: model.reduced,
  };
  return h.div
    .class("explainer-stage")
    .onMount(ObserveStage({}).pipe(Mount.map((visible) => PhuxExplainerMessage.ChangedStageVisibility({ visible }))))
    .children(
      h.div
        .class("stage-toolbar")
        .children(
          h.label.children(
            "Client ",
            h.select
              .attr("aria-label", "Client")
              .value(model.client)
              .on("change", ({ value }) => PhuxExplainerMessage.SelectedClient({ value }))
              .children(CLIENTS.map((name) => h.option.key(name).attr("value", name).children(name))),
          ),
          h.button
            .attrs({ type: "button", "aria-pressed": String(model.technical) })
            .on("click", PhuxExplainerMessage.ClickedProtocolDetail())
            .children(`Protocol detail ${model.technical ? "on" : "off"}`),
        ),
      Diagram(h, frame),
      Diagram(h, { ...frame, compact: true }),
      h.div
        .class("playback-controls")
        .children(
          h.button
            .attr("type", "button")
            .disabled(model.reduced)
            .on("click", PhuxExplainerMessage.ClickedPlay())
            .children(model.playing ? "Pause" : "Play scenario"),
          h.label
            .class("timeline-label")
            .children(
              "Timeline",
              h.input
                .attrs({
                  type: "range",
                  min: "0",
                  max: String(duration(scenario)),
                  step: "0.01",
                  "aria-valuetext": `Step ${active + 1}: ${beat.title}`,
                })
                .value(String(model.time))
                .on("input", ({ value }) => PhuxExplainerMessage.ScrubbedTimeline({ value: Number(value) })),
            ),
          h.span.class("step-counter").children(`${active + 1} / ${scenario.beats.length}`),
        ),
    );
});

const story = PhuxExplainerDef.fragment((h, model: PhuxExplainerModel) => {
  const scenario = scenarioOf(model);
  const active = beatAt(scenario, model.time);
  const beat = scenario.beats[active]!;
  return h.div
    .class("explainer-story")
    .children(
      h.div.children(
        h.h3.children(scenario.title),
        h.p.children(scenario.summary),
        h.a
          .attr("href", docsHref(scenario.href))
          .children("Go deeper in the docs ", h.span.attr("aria-hidden", "true").children("→")),
      ),
      h.div.children(
        h.div
          .class("beat-picker")
          .attrs({ role: "group", "aria-label": "Story steps" })
          .children(
            scenario.beats.map((item, index) =>
              h.button
                .key(item.title)
                .attrs({
                  type: "button",
                  "aria-pressed": String(active === index),
                  "aria-label": `Step ${index + 1}: ${item.title}`,
                })
                .on("click", PhuxExplainerMessage.ClickedStep({ index }))
                .children(String(index + 1)),
            ),
          ),
        h.div
          .class("beat-copy")
          .attrs({ "aria-live": model.playing ? "off" : "polite", "aria-atomic": "true" })
          .children(h.h4.children(beat.title), h.p.children(model.technical ? beat.detail : beat.text)),
      ),
    );
});

const film = PhuxExplainerDef.fragment((h, model: PhuxExplainerModel) =>
  h.details
    .class("architecture-film")
    .on("toggle", ({ open }) => PhuxExplainerMessage.ToggledFilm({ open }))
    .children(
      h.summary.children("The whole system in 16 seconds ", h.span.children("Watch the Psychopomp film")),
      h.video
        .attrs({
          controls: "",
          playsinline: "",
          preload: "none",
          width: "1920",
          height: "1080",
          poster: "/motion/phux-architecture-poster.jpg",
          "aria-label": "phux architecture film, silent",
          "aria-describedby": "film-description",
        })
        .onMount(PauseFilm({ open: model.filmOpen }))
        .children(
          h.source.attrs({ src: "/motion/phux-architecture.mp4", type: "video/mp4" }),
          h.a.attr("href", "/motion/phux-architecture.mp4").children("Download the architecture film"),
        ),
      h.p
        .id("film-description")
        .children(
          "Clients and agents send structured input to the server. A PTY runs the program and emits VT bytes. " +
            "Detaching a client leaves the server-owned terminal running. A federation hub exposes remote " +
            "resources; their processes stay on their owning machines. The hub is a phux server role, not a " +
            "required extra service.",
        ),
      h.p.children(
        "Silent film rendered with ",
        h.a.attr("href", "https://github.com/kitlangton/psychopomp").children("Kit Langton’s Psychopomp"),
        ". Timing is illustrative, not a latency benchmark.",
      ),
    ),
);

export const PhuxExplainer = PhuxExplainerDef.make({
  // Still until the browser reports the visitor's motion preference.
  init: () => ({
    selected: 0,
    technical: false,
    client: CLIENTS[0],
    time: 0,
    playing: false,
    reduced: true,
    stageVisible: false,
    tabVisible: true,
    filmOpen: false,
  }),
  update: {
    ClickedScenario: ($, { index }) => $.evolve({ selected: index, ...seek(0) }),
    ClickedProtocolDetail: ($) => $.evolve({ technical: !$.model.technical }),
    SelectedClient: ($, { value }) => $.evolve({ client: value }),
    // A finished scenario plays again from the start.
    ClickedPlay: ($) =>
      $.model.time >= duration(scenarioOf($.model))
        ? $.evolve({ time: 0, playing: true })
        : $.evolve({ playing: !$.model.playing }),
    ScrubbedTimeline: ($, { value }) => $.evolve(seek(value)),
    ClickedStep: ($, { index }) => $.evolve(seek(index * BEAT_SECONDS)),
    ToggledFilm: ($, { open }) => $.evolve({ filmOpen: open }),
    ChangedReducedMotion: ($, { reduced }) => $.evolve({ reduced, playing: reduced ? false : $.model.playing }),
    ChangedStageVisibility: ($, { visible }) => $.evolve({ stageVisible: visible }),
    ChangedTabVisibility: ($, { visible }) => $.evolve({ tabVisible: visible }),
    TickedFrame: ($, { delta }) => {
      const end = duration(scenarioOf($.model));
      const time = Math.min(end, $.model.time + Math.min(delta, MAX_FRAME_MS) / 1000);
      return $.evolve({ time, playing: time < end });
    },
  },
  subscriptions: ({ model }) => [
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reduced) =>
      PhuxExplainerMessage.ChangedReducedMotion({ reduced }),
    ),
    HtmlSubscription.onVisibility((visible) => PhuxExplainerMessage.ChangedTabVisibility({ visible })),
    model.playing &&
      !model.reduced &&
      model.stageVisible &&
      model.tabVisible &&
      HtmlSubscription.onAnimationFrame((delta) => PhuxExplainerMessage.TickedFrame({ delta })),
  ],
  // The section and its <noscript> note are the page's (src/components/motion/render.ts).
  view: (h, model) =>
    h.div
      .class("explainer-body")
      .children(
        heading(h),
        scenarioPicker(h, model),
        stage(h, model),
        story(h, model),
        film(h, model),
        h.p
          .class("motion-note")
          .children(
            (model.reduced
              ? "Still mode: choose steps or scrub the timeline. "
              : "Motion starts only when you press Play. ") +
              "Illustrative scenarios, not a live session. iPhone is in TestFlight beta.",
          ),
      ),
});
