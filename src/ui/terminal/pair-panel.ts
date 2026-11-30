/**
 * Pair a phone with the hero's demo session: the same shell on a second
 * screen, no install and no sign-in on the phone. The page fragment keeps the
 * single-use code out of page requests and referrers; the WebSocket upgrade
 * still carries it (src/pages/phone.astro).
 *
 * The parent keys this panel by the code, so a new session starts it fresh.
 */
import { Command, Component, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema, Stream } from "effect";
import { SessionPairSchema } from "./session.ts";

/** Where the demo Worker answers about one pairing code. */
export function pairStatusUrl(wsUrl: string): string | null {
  try {
    const endpoint = new URL(wsUrl);
    if (endpoint.protocol !== "wss:" && endpoint.protocol !== "ws:") return null;
    endpoint.protocol = endpoint.protocol === "wss:" ? "https:" : "http:";
    endpoint.pathname = "/session/pair";
    endpoint.search = "";
    return endpoint.toString();
  } catch {
    return null;
  }
}

export const PairPanelProps = Schema.Struct({
  wsUrl: Schema.String,
  /** This page's origin: the phone link is `<origin>/phone#<code>`. */
  origin: Schema.String,
  pair: SessionPairSchema,
});

const QrCode = Schema.Struct({ size: Schema.Number, path: Schema.String });

const PairPanelMessage = UiSchema.TaggedEnum({
  ClickedToggle: {},
  ClickedCopy: {},
  CompletedDrawQr: { qr: QrCode },
  CompletedCopyLink: { ok: Schema.Boolean },
  CompletedWaitBeforeResetCopied: {},
  ExpiredCode: {},
  LinkedPhone: {},
});

/** Encodes the link as a QR code. The encoder loads only when someone asks to pair. */
export class DrawQr extends Command.Service<DrawQr>()("pair/DrawQr", {
  args: { link: Schema.String },
  success: PairPanelMessage,
}) {}

export class CopyLink extends Command.Service<CopyLink>()("pair/CopyLink", {
  args: { link: Schema.String },
  success: PairPanelMessage,
}) {}

const QR_MODULE = 10;

const pairBrowserLayer = Layer.mergeAll(
  DrawQr.toLayer(({ link }) =>
    Effect.promise(async () => {
      const { encode } = await import("uqr");
      const result = encode(link, { ecc: "M", border: 1 });
      // The modules as one path, as uqr's renderSVG draws them.
      let path = "";
      result.data.forEach((row, y) =>
        row.forEach((dark, x) => {
          if (dark) path += `M${x * QR_MODULE},${y * QR_MODULE}h${QR_MODULE}v${QR_MODULE}h-${QR_MODULE}z`;
        }),
      );
      return PairPanelMessage.CompletedDrawQr({ qr: { size: result.size * QR_MODULE, path } });
    }),
  ),
  CopyLink.toLayer(({ link }) =>
    Effect.promise(() =>
      navigator.clipboard.writeText(link).then(
        () => PairPanelMessage.CompletedCopyLink({ ok: true }),
        // Clipboard refusal leaves the link visible in the QR.
        () => PairPanelMessage.CompletedCopyLink({ ok: false }),
      ),
    ),
  ),
);

const WaitBeforeResetCopied = Command.make("pair/WaitBeforeResetCopied", {}, () =>
  Effect.sleep("1400 millis").pipe(Effect.as(PairPanelMessage.CompletedWaitBeforeResetCopied())),
);

async function isLinked(probe: string): Promise<boolean> {
  try {
    const response = await fetch(probe, { headers: { Accept: "application/json" } });
    if (!response.ok) return false;
    const value = (await response.json()) as { linked?: unknown };
    return value.linked === true;
  } catch {
    // A failed poll is not a failed pairing; the next tick tries again.
    return false;
  }
}

const PairPanelNoDeps = Html.component({
  name: "PairPanel",
  props: PairPanelProps,
  model: Schema.Struct({
    open: Schema.Boolean,
    linked: Schema.Boolean,
    copied: Schema.Boolean,
    expired: Schema.Boolean,
    qr: Schema.NullOr(QrCode),
  }),
  message: PairPanelMessage,
}).make({
  init: () => ({ open: false, linked: false, copied: false, expired: false, qr: null }),
  update: {
    ClickedToggle: ($) => {
      const opened = $.evolve({ open: !$.model.open });
      return !$.model.open && $.model.qr === null
        ? opened.run(DrawQr.make({ link: phoneLink($.props.origin, $.props.pair.code) }))
        : opened;
    },
    CompletedDrawQr: ($, { qr }) => $.evolve({ qr }),
    ClickedCopy: ($) => $.run(CopyLink.make({ link: phoneLink($.props.origin, $.props.pair.code) })),
    CompletedCopyLink: ($, { ok }) => (ok ? $.evolve({ copied: true }).run(WaitBeforeResetCopied.make({})) : $.model),
    CompletedWaitBeforeResetCopied: ($) => $.evolve({ copied: false }),
    ExpiredCode: ($) => $.evolve({ expired: true }),
    LinkedPhone: ($) => $.evolve({ linked: true }),
  },
  view: (h, model) =>
    h.div
      .class("mux-pair")
      .children(
        h.button
          .class("mux-pair-toggle")
          .attrs({ type: "button", "aria-expanded": String(model.open) })
          .on("click", PairPanelMessage.ClickedToggle())
          .children(model.linked ? "Phone linked" : "Pair phone"),
        model.open &&
          h.div
            .class("mux-pair-body")
            .children(
              model.expired && !model.linked
                ? h.p.class("mux-pair-text").children("This code expired. Reload for a fresh shell.")
                : [
                    h.span
                      .class("mux-pair-code")
                      .attr("aria-hidden", "true")
                      .children(
                        model.qr &&
                          h.svg
                            .attrs({ xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${model.qr.size} ${model.qr.size}` })
                            .children(
                              h.rect.attrs({ fill: "white", width: String(model.qr.size), height: String(model.qr.size) }),
                              h.path.attrs({ fill: "black", d: model.qr.path }),
                            ),
                      ),
                    h.div
                      .class("mux-pair-text")
                      .children(
                        h.p.children("Scan. Same shell, on your phone."),
                        h.p
                          .class("mux-pair-state")
                          .attr("role", "status")
                          .children(model.linked ? "Linked. Both screens drive this shell." : "Waiting for your phone…"),
                        h.button
                          .class("mux-pair-copy")
                          .attr("type", "button")
                          .on("click", PairPanelMessage.ClickedCopy())
                          .children(model.copied ? "Link copied" : "Copy link"),
                        h.details
                          .class("mux-secure")
                          .children(
                            h.summary.children("How this is secured"),
                            h.p.children(
                              "This view gets one code. It is an HMAC-SHA256 token scoped to attach: it can join this shell and cannot open another. It works once, expires in five minutes, and ends with the session. The phone link keeps the code in the URL fragment, so the page request never sends it.",
                            ),
                            h.p.children(
                              h.a
                                .attr("href", "https://github.com/no-phux/website/blob/main/worker/src/pairing.ts")
                                .children("pairing.ts"),
                              h.span.attr("aria-hidden", "true").children(" · "),
                              h.a.attr("href", "https://github.com/no-phux/website/blob/main/worker/src/token.ts").children("token.ts"),
                            ),
                          ),
                      ),
                  ],
            ),
      ),
  subscriptions: ({ model, props }) => {
    const status = pairStatusUrl(props.wsUrl);
    return [
      // A pairing code lives five minutes. Say so instead of offering a QR
      // that would be refused: the shell is disposable, so reloading for a
      // fresh one is the honest recovery.
      !model.expired &&
        Subscription.make("PairExpiry", [props.pair.expiresAt], ([expiresAt]) =>
          Stream.fromEffect(Effect.suspend(() => Effect.sleep(Math.max(0, expiresAt - Date.now())))).pipe(
            Stream.map(() => PairPanelMessage.ExpiredCode()),
          ),
        ),
      model.open &&
        !model.linked &&
        status !== null &&
        Subscription.make("PairStatus", [status, props.pair.code], ([url, code]) => {
          const probe = new URL(url);
          probe.searchParams.set("code", code);
          return Stream.tick("1500 millis").pipe(
            Stream.mapEffect(() => Effect.promise(() => isLinked(probe.toString()))),
            Stream.filter((linked) => linked),
            Stream.map(() => PairPanelMessage.LinkedPhone()),
          );
        }),
    ];
  },
});

function phoneLink(origin: string, code: string) {
  return `${origin}/phone#${code}`;
}

export const PairPanel = PairPanelNoDeps.pipe(Component.provide(pairBrowserLayer));
