/**
 * The phone half of the pairing link (src/pages/phone.astro): read the
 * single-use code out of the URL fragment (it never reached a server, and
 * never reaches one now), then attach this screen to the session that minted
 * it.
 *
 * The code is spent by the attachment itself, so there is no "connect" button
 * to press and nothing to install: open the link and the shell is there.
 */
import { Mount, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { engineMount } from "../engine.ts";
import { PhuxTerminal, phuxTerminalProps } from "../terminal/phux-terminal.ts";
import "../terminal/PhonePair.css";

export const PhonePairProps = Schema.Struct({ wsUrl: Schema.String });
export type PhonePairProps = typeof PhonePairProps.Type;

const PhonePairMessage = UiSchema.TaggedEnum({ CompletedReadPairCode: { code: Schema.String } });

/** Takes the code from the fragment and drops it from the visible URL: it is single-use. */
const ReadPairCode = engineMount("ReadPairCode", { args: {} }, {
  acquire: (_node: HTMLElement, _args, emit: (code: string) => void) => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get("code") ?? window.location.hash.slice(1);
    history.replaceState({}, "", window.location.pathname);
    emit(code);
  },
  release: () => {},
});

/** The demo endpoint with this phone's attach code, or null when the site has none configured. */
export function attachEndpoint(wsUrl: string, code: string): string | null {
  try {
    const url = new URL(wsUrl);
    url.searchParams.set("attach", code);
    return url.toString();
  } catch {
    return null;
  }
}

const note = <M>(h: Html.H<M>, text: string) => h.p.class("phone-note").attr("role", "status").children(text);

export const PhonePair = Html.component({
  name: "PhonePair",
  props: PhonePairProps,
  model: Schema.Struct({ reading: Schema.Boolean, code: Schema.String }),
  message: PhonePairMessage,
}).make({
  init: () => ({ reading: true, code: "" }),
  update: { CompletedReadPairCode: ($, { code }) => $.evolve({ reading: false, code }) },
  view: (h, model) => {
    const reader = h.div
      .class("phone-pair")
      .onMount(ReadPairCode({}).pipe(Mount.map((code) => PhonePairMessage.CompletedReadPairCode({ code }))));
    if (model.reading) return reader.children(note(h, "Reading your pairing link…"));
    if (model.code === "")
      return reader.children(
        note(
          h,
          "This link is missing its pairing code. Open the demo on phux.sh and scan the code there, or paste the link as printed.",
        ),
      );
    // A build with no hosted-shell endpoint has nothing to attach to. Say so
    // rather than failing to parse an absent URL.
    const endpoint = attachEndpoint(h.props.wsUrl, model.code);
    if (endpoint === null)
      return reader.children(
        note(h, "Hosted shells are not configured on this site, so this pairing link has nothing to attach to."),
      );
    return reader.children(
      PhuxTerminal(h, {
        props: phuxTerminalProps({
          wsUrl: endpoint,
          mode: "demo",
          cols: 46,
          rows: 18,
          autoStart: true,
          focusOnStart: true,
          hasActions: true,
        }),
        onEmit: { UpdatedSession: () => undefined },
        slots: { actions: h.span.class("phone-title").children("Same shell as your screen") },
      }),
    );
  },
});
