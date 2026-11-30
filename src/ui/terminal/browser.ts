/**
 * The hosted terminal's browser side outside the session itself: sign-in and
 * sign-out over `/auth/*`, warming the client, telling an embedding parent
 * what changed, handing it the keyboard back or taking it on engage, and
 * watching the page's OAuth return.
 */
import { Command } from "@effect/ui";
import { Effect, Layer, Schema } from "effect";
import { nativeAuthStartUrl } from "../../components/terminal/auth-start.ts";
import { warmPhuxTerminal } from "../../components/terminal/core.ts";
import {
  isEmbedReleaseChord,
  postEmbedClose,
  postEmbedRelease,
  postEmbedSession,
  postEmbedStatus,
} from "../../components/terminal/embed-status.ts";
import { engineMount } from "../engine.ts";
import { Identity, PhuxTerminalMessage, Provider, SessionView } from "./schema.ts";

// ---------------------------------------------------------------------------
// Browser Commands
// ---------------------------------------------------------------------------

export async function fetchIdentity(): Promise<Identity | null> {
  const response = await fetch(`${window.location.origin}/auth/session`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  const value = (await response.json()) as Record<string, unknown>;
  if (
    value.authenticated !== true ||
    (value.provider !== "github" && value.provider !== "google") ||
    typeof value.display !== "string"
  )
    return null;
  return {
    provider: value.provider,
    display: value.display,
    ...(typeof value.email === "string" ? { email: value.email } : {}),
  };
}

/** Reads who is signed in (`/auth/session`); a failure reads as nobody. */
export class ReadIdentity extends Command.Service<ReadIdentity>()("terminal/ReadIdentity", {
  args: { purpose: Schema.Literals(["start", "auth"]) },
  success: PhuxTerminalMessage,
}) {}

/** Ends the native sign-in (`/auth/logout`). */
export class SignOut extends Command.Service<SignOut>()("terminal/SignOut", {
  args: {},
  success: PhuxTerminalMessage,
}) {}

/** Starts a provider sign-in: this page, or a popup when the shell is embedded (providers refuse iframes). */
export class BeginSignIn extends Command.Service<BeginSignIn>()("terminal/BeginSignIn", {
  args: { provider: Provider },
  success: PhuxTerminalMessage,
}) {}

/** Loads the terminal client on intent; this never allocates a hosted session. */
export class WarmTerminal extends Command.Service<WarmTerminal>()("terminal/WarmTerminal", { args: {} }) {}

export const EmbedNotice = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("status"), status: Schema.Literals(["loading", "unlock", "live", "error", "closed"]) }),
  Schema.Struct({ kind: Schema.Literal("session"), session: SessionView }),
  Schema.Struct({ kind: Schema.Literal("close"), code: Schema.Number, category: Schema.String, wasClean: Schema.Boolean }),
]);

/** Tells the allowed parent of an embedded shell what changed (src/components/terminal/embed-status.ts). */
export class NotifyEmbedParent extends Command.Service<NotifyEmbedParent>()("terminal/NotifyEmbedParent", {
  args: { origin: Schema.String, notice: EmbedNotice },
}) {}

export const phuxTerminalBrowserLayer = Layer.mergeAll(
  ReadIdentity.toLayer(({ purpose }) =>
    Effect.promise(() => fetchIdentity().catch(() => null)).pipe(
      Effect.map((identity) => PhuxTerminalMessage.CompletedReadIdentity({ identity, purpose })),
    ),
  ),
  SignOut.toLayer(() =>
    Effect.promise(async () => {
      try {
        const response = await fetch(`${window.location.origin}/auth/logout`, { method: "POST", credentials: "include" });
        return response.ok ? PhuxTerminalMessage.SucceededSignOut() : PhuxTerminalMessage.FailedSignOut();
      } catch {
        return PhuxTerminalMessage.FailedSignOut();
      }
    }),
  ),
  BeginSignIn.toLayer(({ provider }) =>
    Effect.sync(() => {
      const returnPath = window.location.pathname === "/embed" ? "/embed" : "/";
      const url = nativeAuthStartUrl(window.location.origin, provider, returnPath);
      if (window.parent === window) {
        window.location.assign(url);
        return PhuxTerminalMessage.CompletedBeginSignIn({ blocked: false });
      }
      // Providers cannot sign in inside an iframe. Keep the embedded client
      // alive and use AuthReturn's origin-checked completion message.
      const popup = window.open(url, "phux-native-auth", "popup,width=600,height=740");
      return PhuxTerminalMessage.CompletedBeginSignIn({ blocked: !popup });
    }),
  ),
  WarmTerminal.toLayer(() => Effect.sync(() => void warmPhuxTerminal().catch(() => {}))),
  NotifyEmbedParent.toLayer(({ origin, notice }) =>
    Effect.sync(() => {
      if (!origin || window.parent === window) return;
      if (notice.kind === "status") postEmbedStatus(window.parent, document.referrer, origin, notice.status);
      else if (notice.kind === "session") postEmbedSession(window.parent, document.referrer, origin, notice.session);
      else postEmbedClose(window.parent, document.referrer, origin, notice);
    }),
  ),
);


// ---------------------------------------------------------------------------
// Mounts
// ---------------------------------------------------------------------------

export type AuthWatchEvent =
  | { readonly type: "started"; readonly authError: string | null }
  | { readonly type: "completion"; readonly result: string; readonly error: string | null };

export function isAuthCompletion(event: MessageEvent): boolean {
  return (
    event.origin === window.location.origin &&
    event.data !== null &&
    typeof event.data === "object" &&
    event.data.source === "phux-auth" &&
    event.data.type === "complete"
  );
}

/**
 * Reads the page's OAuth return (AuthReturn.astro leaves it on <html>) once,
 * then reports a sign-in popup's origin-checked completion message.
 */
export const WatchAuth = engineMount("WatchAuth", { args: {} }, {
  acquire: (_node: HTMLElement, _args, emit: (event: AuthWatchEvent) => void) => {
    const root = document.documentElement.dataset;
    const authError = root.nativeAuthResult === "error" ? (root.nativeAuthError ?? "Sign-in did not finish. Please try again.") : null;
    delete root.nativeAuthResult;
    delete root.nativeAuthError;
    emit({ type: "started", authError });
    const listen = (event: MessageEvent) => {
      if (!isAuthCompletion(event)) return;
      const error = typeof event.data.error === "string" ? event.data.error.slice(0, 300) : null;
      emit({ type: "completion", result: String(event.data.result), error });
    };
    window.addEventListener("message", listen);
    return listen;
  },
  release: (listen) => window.removeEventListener("message", listen),
});


type EmbedWatch = { readonly abort: AbortController; live: boolean };

/** Nothing in the embed holds focus: the parent just focused the iframe. */
function focusIsIdle(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || active === document.documentElement;
}

/**
 * The embed's side of its allowed parent's focus handling
 * (src/components/terminal/embed-status.ts): the release chord posts
 * `phux:release` instead of reaching the shell, and the parent focusing the
 * iframe (its "engage") focuses the live terminal when nothing in the embed
 * holds focus already. Inert outside an iframe or without a parent origin.
 */
export const WatchEmbedParent = engineMount(
  "WatchEmbedParent",
  { args: { origin: Schema.String, live: Schema.Boolean } },
  {
    acquire: (node: HTMLElement, { origin, live }): EmbedWatch => {
      const watch: EmbedWatch = { abort: new AbortController(), live };
      if (!origin || window.parent === window) return watch;
      const signal = watch.abort.signal;
      // Capture on the window runs before phux-web's keydown on its input.
      window.addEventListener(
        "keydown",
        (event) => {
          if (!isEmbedReleaseChord(event)) return;
          if (!postEmbedRelease(window.parent, document.referrer, origin)) return;
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        { capture: true, signal },
      );
      window.addEventListener(
        "focus",
        (event) => {
          if (event.target !== window || !watch.live) return;
          // A click inside the frame focuses its own target in this same
          // task; only a bare frame focus (the parent's engage) leaves none.
          setTimeout(() => {
            if (signal.aborted || !watch.live || !focusIsIdle()) return;
            node.querySelector<HTMLCanvasElement>("canvas.pterm-canvas")?.focus({ preventScroll: true });
          }, 0);
        },
        { signal },
      );
      return watch;
    },
    update: (watch, { live }) => {
      watch.live = live;
    },
    release: (watch) => watch.abort.abort(),
  },
);
