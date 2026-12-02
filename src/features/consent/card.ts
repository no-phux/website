/**
 * The opt-in analytics card (src/features/consent/consent.ts), as an Effect UI island.
 *
 * Shown once, 900 ms after a first visit, until the visitor chooses; never
 * shown to browsers sending Global Privacy Control (they read as "denied").
 * Anything with `data-consent-open` reopens it ("Privacy choices"): the
 * client entry turns those clicks into a `phux:consent-open` document event,
 * and starts the island if it has not started (src/ui/client.ts starts it on
 * demand). A request made before the island listened is read on its first
 * read of the visitor's choice.
 */
import { Command, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { Button } from "../../vendor/effect-ui/fluid/button.ts";
import { cn } from "../../vendor/effect-ui/fluid/lib/utils.ts";
import { CONSENT_OPEN_EVENT, returnConsentFocus, takeConsentOpen } from "./consent-events.ts";
import { consentState, deny, grant } from "./consent.ts";

const FIRST_VISIT_DELAY = "900 millis";

const Choice = Schema.Literals(["granted", "denied"]);

const ConsentMessage = UiSchema.TaggedEnum({
  CompletedReadConsent: { undecided: Schema.Boolean },
  CompletedReadForReopen: { granted: Schema.Boolean },
  ClickedChoice: { choice: Choice },
  RequestedOpen: {},
  PressedEscape: {},
});

/** Reads the visitor's standing choice from the browser. */
export class ReadConsent extends Command.Service<ReadConsent>()("consent/ReadConsent", {
  args: { reopen: Schema.Boolean },
  success: ConsentMessage,
}) {}

/** Stores a choice (cookies, plus the consented event) through src/features/consent/consent.ts. */
export class RecordConsent extends Command.Service<RecordConsent>()("consent/RecordConsent", {
  args: { choice: Choice },
}) {}

/** Returns focus to the control that opened the card, or the main region, once it hides. */
export class ReturnConsentFocus extends Command.Service<ReturnConsentFocus>()("consent/ReturnConsentFocus", {
  args: {},
}) {}

const Allow = Html.ref("Consent.allow", "button");
const Deny = Html.ref("Consent.deny", "button");

export const ConsentProps = Schema.Struct({ details: Schema.String });

export const Consent = Html.component({
  name: "Consent",
  props: ConsentProps,
  model: Schema.Struct({ visible: Schema.Boolean }),
  message: ConsentMessage,
  restore: false,
}).make({
  init: ($) => $.set({ visible: false }).run(ReadConsent.make({ reopen: false })),
  update: {
    CompletedReadConsent: ($, { undecided }) => (undecided ? $.evolve({ visible: true }) : $.model),
    CompletedReadForReopen: ($, { granted }) =>
      $.evolve({ visible: true }).run(HtmlCommand.focus(granted ? Deny : Allow, (found) => found).pipe(Command.asNoop)),
    ClickedChoice: ($, { choice }) =>
      $.evolve({ visible: false }).run(RecordConsent.make({ choice }), ReturnConsentFocus.make({})),
    RequestedOpen: ($) => $.model.visible ? $.model : $.run(ReadConsent.make({ reopen: true })),
    PressedEscape: ($) => ($.model.visible ? $.evolve({ visible: false }).run(ReturnConsentFocus.make({})) : $.model),
  },
  view: (h, model) =>
    h.aside
      .id("phux-consent")
      .attrs({ "aria-labelledby": "phux-consent-title", hidden: model.visible ? undefined : "" })
      .class(
        cn(
          "consent-card fixed start-4 bottom-4 z-overlay w-[min(22.5rem,calc(100vw-2rem))] rounded-xl p-4",
          "bg-surface-4 text-foreground shadow-surface-6",
        ),
      )
      .on("keydown", ({ key }) => (key === "Escape" ? ConsentMessage.PressedEscape() : undefined))
      .children(
        h.p
          .id("phux-consent-title")
          .class("m-0 mb-1 text-[length:var(--fs-subtitle)] leading-[var(--lh-subtitle)] font-[550]")
          .children("Help shape phux?"),
        h.p
          .class("m-0 text-[length:var(--fs-body)] leading-[var(--lh-body)] text-muted-foreground")
          .children(
            "Allow one first-party cookie so we can see which pages lead to installs. No ads, no third parties, never sold. ",
            h.a.attr("href", h.props.details).class("text-foreground underline underline-offset-4").children("Details"),
          ),
        h.div
          .class("consent-actions mt-3 grid grid-cols-2 gap-2")
          .children(
            Button(h, {
              variant: "tertiary",
              children: ["No thanks"],
              onPress: ConsentMessage.ClickedChoice({ choice: "denied" }),
            })
              .ref(Deny)
              .attr("data-consent", "deny"),
            Button(h, {
              variant: "primary",
              children: ["Allow"],
              onPress: ConsentMessage.ClickedChoice({ choice: "granted" }),
            })
              .ref(Allow)
              .attr("data-consent", "grant"),
          ),
      ),
  subscriptions: () => [
    HtmlSubscription.onCustomEvent(CONSENT_OPEN_EVENT, () => {
      // Heard live: the request needs no replay on a later read.
      takeConsentOpen();
      return ConsentMessage.RequestedOpen();
    }),
  ],
});

/** The browser's consent store, provided by the client entry. */
export const consentBrowserLayer = Layer.mergeAll(
  ReadConsent.toLayer(({ reopen }) =>
    reopen || takeConsentOpen()
      ? Effect.sync(() => ConsentMessage.CompletedReadForReopen({ granted: consentState() === "granted" }))
      : Effect.sleep(FIRST_VISIT_DELAY).pipe(
          Effect.map(() => ConsentMessage.CompletedReadConsent({ undecided: consentState() === null })),
        ),
  ),
  RecordConsent.toLayer(({ choice }) => Effect.sync(() => (choice === "granted" ? grant() : deny()))),
  ReturnConsentFocus.toLayer(() => Effect.sync(returnConsentFocus)),
);
