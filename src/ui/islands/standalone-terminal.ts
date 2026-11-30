/**
 * The hosted terminal as a page's own island (src/pages/embed.astro). The
 * terminal (src/ui/terminal/phux-terminal.ts) takes its host's header actions
 * in a slot, which only a parent can fill, so a page mounts it through this
 * root, which fills none.
 */
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { PhuxTerminal, PhuxTerminalProps } from "../terminal/phux-terminal.ts";

export const StandaloneTerminal = Html.component({
  name: "StandaloneTerminal",
  props: PhuxTerminalProps,
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => PhuxTerminal(h, { props: h.props, onEmit: { UpdatedSession: () => undefined } }),
});
