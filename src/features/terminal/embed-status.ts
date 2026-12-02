/**
 * The /embed page's postMessage protocol with the one parent it trusts
 * (`statusParentOrigin` in src/pages/embed.astro, today https://phall.io).
 *
 * Every message goes to that exact origin, and only when the embedding page's
 * referrer has that origin too; nothing is ever posted to `*`. Each one is a
 * plain object with exactly these keys:
 *
 * - `{ source: "phux-embed", type: "phux:status", status }`: `loading`,
 *   `unlock`, `live`, `error` or `closed`.
 * - `{ source: "phux-embed", type: "phux:session", backend, expiresAt,
 *   fallbackReason? }`: which backend serves the session and when it ends.
 * - `{ source: "phux-embed", type: "phux:close", code, category, wasClean }`:
 *   why the session's socket closed.
 * - `{ source: "phux-embed", type: "phux:release" }`: the visitor pressed the
 *   release chord, Ctrl+Shift+X (`EMBED_RELEASE_CHORD`), and wants the page's
 *   keyboard back. A terminal takes Tab and Escape, so without this a keyboard
 *   user cannot leave the iframe (WCAG 2.1.2). The chord never reaches the
 *   shell. Terminals keep Ctrl+Shift chords for themselves (phux-web already
 *   uses Ctrl+Shift+C and Ctrl+Shift+F), and phux's prefix is Ctrl+a.
 *
 * The parent sends the embed no messages. It engages the shell by focusing
 * the iframe element; the embed answers that focus by focusing the live
 * terminal (src/features/terminal/browser.ts, `WatchEmbedParent`).
 */
import type {
  SessionBackend,
  SessionFallbackReason,
} from "./core";

export type EmbedStatus = "loading" | "unlock" | "live" | "error" | "closed";

interface ParentWindow {
  postMessage(message: unknown, targetOrigin: string): void;
}

/**
 * Resolve the one origin we are willing to talk to, or null when the
 * referrer is missing, malformed, or simply not the parent we expect.
 */
function allowedOrigin(referrer: string, allowedParentOrigin: string): string | null {
  let allowed: URL;
  let source: URL;
  try {
    allowed = new URL(allowedParentOrigin);
    source = new URL(referrer);
  } catch {
    return null;
  }
  return source.origin === allowed.origin ? allowed.origin : null;
}

export function postEmbedStatus(
  parent: ParentWindow,
  referrer: string,
  allowedParentOrigin: string,
  status: EmbedStatus,
): boolean {
  const origin = allowedOrigin(referrer, allowedParentOrigin);
  if (!origin) return false;
  parent.postMessage({ source: "phux-embed", type: "phux:status", status }, origin);
  return true;
}

/**
 * Tell the parent which backend served this session. phall.io shows it on
 * the deck nameplate; without it that readout has nothing to display.
 */
export function postEmbedSession(
  parent: ParentWindow,
  referrer: string,
  allowedParentOrigin: string,
  session: {
    backend: SessionBackend;
    expiresAt: number;
    fallbackReason?: SessionFallbackReason;
  },
): boolean {
  const origin = allowedOrigin(referrer, allowedParentOrigin);
  if (!origin) return false;
  parent.postMessage(
    { source: "phux-embed", type: "phux:session", ...session },
    origin,
  );
  return true;
}

export function postEmbedClose(
  parent: ParentWindow,
  referrer: string,
  allowedParentOrigin: string,
  close: { code: number; category: string; wasClean: boolean },
): boolean {
  const origin = allowedOrigin(referrer, allowedParentOrigin);
  if (!origin) return false;
  parent.postMessage(
    { source: "phux-embed", type: "phux:close", ...close },
    origin,
  );
  return true;
}

/** The release chord as people read it (and as `aria-keyshortcuts` spells it). */
export const EMBED_RELEASE_CHORD = "Control+Shift+X";

/** The parts of a keydown the release chord reads. */
export interface ChordKey {
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
  readonly isComposing: boolean;
}

/**
 * Ctrl+Shift+X, by physical key like phux-web's own Ctrl+Shift chords, with
 * no Alt or Command and never in the middle of an IME composition.
 */
export function isEmbedReleaseChord(key: ChordKey): boolean {
  return (
    key.code === "KeyX" &&
    key.ctrlKey &&
    key.shiftKey &&
    !key.altKey &&
    !key.metaKey &&
    !key.isComposing
  );
}

/** Hand the keyboard back to the parent: `{ source, type: "phux:release" }`. */
export function postEmbedRelease(
  parent: ParentWindow,
  referrer: string,
  allowedParentOrigin: string,
): boolean {
  const origin = allowedOrigin(referrer, allowedParentOrigin);
  if (!origin) return false;
  parent.postMessage({ source: "phux-embed", type: "phux:release" }, origin);
  return true;
}
