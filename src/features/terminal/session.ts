/** Session shapes the terminal shares with its hosts, kept apart so a host can name them without loading the terminal. */
import { Schema } from "effect";

/** A single-use pairing code for a second screen (worker/src/session-info.ts). */
export const SessionPairSchema = Schema.Struct({ code: Schema.String, expiresAt: Schema.Number });
export type SessionPair = typeof SessionPairSchema.Type;
