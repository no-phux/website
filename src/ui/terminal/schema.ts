/** The hosted terminal's Schemas: props, Model, messages, events, and the copy each outcome shows. */
import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { THUMB_KEYS, type ThumbKey } from "../../components/terminal/core.ts";
import { PUBLIC_FALLBACK_REASONS } from "../../../worker/src/session-info.ts";
import { SessionPairSchema } from "./session.ts";

export const Mode = Schema.Literals(["demo", "portfolio", "native"]);
export type Mode = typeof Mode.Type;
export const Phase = Schema.Literals(["idle", "checking", "unlock", "connecting", "live", "closed", "error"]);
export const Backend = Schema.Literals(["native", "edge"]);
export const FallbackReason = Schema.Literals(PUBLIC_FALLBACK_REASONS);
export type FallbackReason = typeof FallbackReason.Type;
export const Provider = Schema.Literals(["github", "google"]);
export const LaunchModeSchema = Schema.Literals(["demo", "native"]);


export const SessionView = Schema.Struct({
  backend: Backend,
  expiresAt: Schema.Number,
  fallbackReason: Schema.optionalKey(FallbackReason),
  pair: Schema.optionalKey(SessionPairSchema),
});
export type SessionView = typeof SessionView.Type;

export const Identity = Schema.Struct({ provider: Provider, display: Schema.String, email: Schema.optionalKey(Schema.String) });
export type Identity = typeof Identity.Type;

export const PaneState = Schema.Struct({ count: Schema.Number, focused: Schema.String, pending: Schema.Boolean });

export const CloseCategory = Schema.Literals([
  "normal",
  "going-away",
  "protocol",
  "server",
  "unavailable",
  "capacity",
  "rate-limited",
  "bad-request",
  "idle",
  "expired",
  "unauthorized",
  "network",
]);
export const ErrorCategory = Schema.Literals(["protocol", "client", "transport"]);

/** A control's request to the running client, in the order the visitor made them. */
export const PaneAction = Schema.Literals(["split-vertical", "split-horizontal", "next", "close"]);
export type PaneAction = typeof PaneAction.Type;
export const ThumbKeySchema = Schema.Literals(THUMB_KEYS.map((thumb) => thumb.key) as [ThumbKey, ...ThumbKey[]]);
export const ClientRequest = Schema.Union([
  Schema.Struct({ seq: Schema.Number, kind: Schema.Literal("pane"), action: PaneAction }),
  Schema.Struct({ seq: Schema.Number, kind: Schema.Literal("key"), key: ThumbKeySchema }),
  Schema.Struct({ seq: Schema.Number, kind: Schema.Literal("ctrl"), held: Schema.Boolean }),
]);
export type ClientRequest = typeof ClientRequest.Type;
/** Requests kept for the engine to read; more than this between two renders is not a person. */
export const KEPT_REQUESTS = 16;

export const fallbackCopy: Record<FallbackReason, string> = {
  "auth-required": "Sign in to unlock native Linux. This session uses the edge shell.",
  "account-concurrency": "Your native shell is already active. This session uses edge.",
  "hourly-quota": "Six native launches used this hour. Edge remains available.",
  "daily-quota": "Thirty native minutes used today. Edge remains available.",
  "native-capacity": "Native capacity is full. This session uses the edge shell.",
  "ip-capacity": "A native shell is active on this network. This session uses edge.",
  "native-disabled": "Native shells are paused. The edge shell is still online.",
  "native-unhealthy": "Native startup is recovering. The edge shell is online.",
  "startup-timeout": "Native startup timed out. The edge shell took over.",
  "startup-failed": "Native startup failed safely. The edge shell took over.",
};

export const closeCopy: Record<typeof CloseCategory.Type, string> = {
  normal: "The shell exited. Launch again for a fresh session.",
  "going-away": "The server is restarting. Try a fresh session shortly.",
  protocol: "The terminal connection was not compatible. Reload the page and try again.",
  server: "The shell stopped unexpectedly. Try a fresh session.",
  unavailable: "Hosted shells are temporarily unavailable. Please try again shortly.",
  capacity: "All hosted slots are busy. Release any other demo sessions, or try again shortly.",
  "rate-limited": "Too many launches in a short time. Wait a little before trying again.",
  "bad-request": "The server could not accept this session. Reload the page and try again.",
  idle: "This idle shell was released automatically. Launch again when you are ready.",
  expired: "This disposable session reached its time limit. Launch again for a fresh shell.",
  unauthorized: "Native access expired. Sign in again, or choose the no-sign-in edge shell.",
  network: "The connection was lost. Check your network and try a fresh session.",
};

export const errorCopy: Record<typeof ErrorCategory.Type, string> = {
  protocol: "The terminal received an incompatible response. Reload the page and try again.",
  client: "The terminal could not read the server response. Reload the page and try again.",
  transport: "The connection failed. Check your network; hosted capacity may also be temporarily unavailable.",
};

export const NOT_READY =
  "The shell did not become ready. Check your connection and try again; any allocated session has been released.";

export const PhuxTerminalProps = Schema.Struct({
  wsUrl: Schema.String,
  cols: Schema.Number,
  rows: Schema.Number,
  poster: Schema.String,
  posterAlt: Schema.String,
  mode: Mode,
  autoStart: Schema.Boolean,
  focusOnStart: Schema.Boolean,
  /** The parent origin an embedded terminal reports to; empty for none. */
  statusParentOrigin: Schema.String,
  /** The host fills the `actions` slot (it then names the runtime itself). */
  hasActions: Schema.Boolean,
});
export type PhuxTerminalProps = typeof PhuxTerminalProps.Type;

/** Props with the defaults the old component had. */
export const phuxTerminalProps = (props: Partial<PhuxTerminalProps> = {}): PhuxTerminalProps => ({
  wsUrl: "",
  cols: 100,
  rows: 24,
  poster: "",
  posterAlt: "phux session",
  mode: "demo",
  autoStart: false,
  focusOnStart: false,
  statusParentOrigin: "",
  hasActions: false,
  ...props,
});

export const PhuxTerminalModel = Schema.Struct({
  phase: Phase,
  identity: Schema.NullOr(Identity),
  session: Schema.NullOr(SessionView),
  secondsLeft: Schema.NullOr(Schema.Number),
  startupMs: Schema.NullOr(Schema.Number),
  message: Schema.String,
  panes: PaneState,
  paneError: Schema.String,
  ctrlHeld: Schema.Boolean,
  authMessage: Schema.String,
  /** The current launch: its canvas host's key. 0 before any launch and after a release. */
  attempt: Schema.Number,
  /** The runtime the current attempt asked for. */
  attemptMode: Mode,
  /** Whether the attempt's client is still running (it stops itself when the session ends). */
  running: Schema.Boolean,
  requests: Schema.Array(ClientRequest),
  seq: Schema.Number,
});
export type PhuxTerminalModel = typeof PhuxTerminalModel.Type;

export const PhuxTerminalMessage = UiSchema.TaggedEnum({
  StartedAuthWatch: { authError: Schema.NullOr(Schema.String) },
  ReceivedAuthCompletion: { result: Schema.String, error: Schema.NullOr(Schema.String) },
  CompletedReadIdentity: { identity: Schema.NullOr(Identity), purpose: Schema.Literals(["start", "auth"]) },
  ClickedLaunch: { mode: Schema.NullOr(LaunchModeSchema) },
  ShowedLaunchIntent: {},
  ClickedRelease: {},
  ClickedSignOut: {},
  SucceededSignOut: {},
  FailedSignOut: {},
  ClickedSignIn: { provider: Provider },
  CompletedBeginSignIn: { blocked: Schema.Boolean },
  ClickedPaneAction: { action: PaneAction },
  ClickedThumbKey: { key: ThumbKeySchema },
  ClickedCtrl: {},
  ReceivedSession: { session: SessionView },
  EndedSession: {
    kind: Schema.Literals(["close", "error"]),
    category: Schema.String,
    code: Schema.Number,
    wasClean: Schema.Boolean,
  },
  ChangedPanes: { count: Schema.Number, focused: Schema.String, pending: Schema.Boolean, error: Schema.String },
  ChangedModifiers: { ctrl: Schema.Boolean },
  FailedPaneAction: { error: Schema.String },
  BecameReady: { startupMs: Schema.Number },
  FailedLaunch: {},
  TickedClock: { now: Schema.Number },
});
export type PhuxTerminalMessage = typeof PhuxTerminalMessage.Type;

export const PhuxTerminalEvents = UiSchema.TaggedEnum({
  /** The session's pairing envelope changed: a new session, or none (stopped), so hosts retire pairing links. */
  UpdatedSession: { pair: Schema.NullOr(SessionPairSchema) },
});

