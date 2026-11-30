/**
 * Clipboard writes and share sheets that start inside the press itself.
 *
 * WebKit (iOS Safari above all) only allows `navigator.clipboard` writes and
 * `navigator.share` during the user gesture. An Effect UI Command runs after
 * the click handler has returned, so these are engines (src/ui/engine.ts) on
 * the button: the listener calls the browser API synchronously in the click,
 * and only the outcome travels back to the component as a message.
 */
import { Schema } from "effect";
import { engineMount } from "./engine.ts";

function onPress<Args extends object, Event>(
  element: HTMLElement,
  args: Args,
  emit: (event: Event) => void,
  start: (args: Args) => Promise<unknown>,
  outcome: { ok: Event; failed: Event },
) {
  const state = { args, live: true };
  const press = () => {
    let pending: Promise<unknown>;
    try {
      pending = start(state.args);
    } catch (error) {
      pending = Promise.reject(error);
    }
    pending.then(
      () => state.live && emit(outcome.ok),
      () => state.live && emit(outcome.failed),
    );
  };
  element.addEventListener("click", press);
  return { state, stop: () => element.removeEventListener("click", press) };
}

type PressHandle<Args> = { state: { args: Args; live: boolean }; stop: () => void };

const pressLifecycle = {
  update: <Args>(handle: PressHandle<Args>, args: Args) => {
    handle.state.args = args;
  },
  release: <Args>(handle: PressHandle<Args>) => {
    handle.state.live = false;
    handle.stop();
  },
};

/** Copies the given text on each press of the element; emits whether it copied. */
export const CopyTextOnPress = engineMount(
  "CopyTextOnPress",
  { args: { text: Schema.String } },
  {
    acquire: (element: HTMLElement, args, emit: (copied: boolean) => void) =>
      onPress(element, args, emit, ({ text }) => navigator.clipboard.writeText(text), { ok: true, failed: false }),
    ...pressLifecycle,
  },
);

/**
 * Opens the share sheet on each press of the element; emits whether it was
 * shared (false when dismissed or unavailable).
 */
export const ShareOnPress = engineMount(
  "ShareOnPress",
  { args: { title: Schema.String, text: Schema.NullOr(Schema.String), url: Schema.String } },
  {
    acquire: (element: HTMLElement, args, emit: (shared: boolean) => void) =>
      onPress(
        element,
        args,
        emit,
        ({ title, text, url }) => navigator.share(text === null ? { title, url } : { title, text, url }),
        { ok: true, failed: false },
      ),
    ...pressLifecycle,
  },
);
