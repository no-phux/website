/** The /_design specimen's fixed tables (src/pages/[design].astro). */
import { statusWord } from "./vocabulary";

export type Mark = "needs-you" | "failed" | "done" | "working" | "ring" | "unknown" | "ended" | "bell";
// The status ladder (brand phux.tokens.json `status`): tone colour, word and mark, always together.
export const ladder: { label: string; word: string; tone: string; mark: Mark; bold: boolean }[] = [
  { label: "needs you", word: statusWord("needs_you"), tone: "--phux-status-needs-you", mark: "needs-you", bold: true },
  { label: "failed", word: statusWord("failed"), tone: "--phux-status-failed", mark: "failed", bold: true },
  { label: "lost", word: statusWord("lost"), tone: "--phux-status-failed", mark: "failed", bold: true },
  { label: "done, unseen", word: statusWord("done"), tone: "--phux-status-done", mark: "done", bold: true },
  { label: "working", word: statusWord("working"), tone: "--phux-status-working", mark: "working", bold: false },
  { label: "done, seen", word: statusWord("done"), tone: "--phux-status-idle", mark: "ring", bold: false },
  { label: "idle", word: statusWord("idle"), tone: "--phux-status-idle", mark: "ring", bold: false },
  { label: "unknown", word: "claude", tone: "--phux-status-unknown", mark: "unknown", bold: false },
  { label: "ended", word: statusWord("ended"), tone: "--phux-text-faint", mark: "ended", bold: false },
  { label: "bell", word: statusWord("bell"), tone: "--phux-status-bell", mark: "bell", bold: false },
];

/** The specimen's query toggles; DESIGN_SYSTEM.md lists them. */
export const toggles = [
  { label: "Dark", query: "?mode=dark" },
  { label: "Light", query: "?mode=light" },
  { label: "System", query: "?mode=system" },
  { label: "Reader", query: "?design=reader" },
  { label: "Reader dark", query: "?design=reader&mode=dark" },
  { label: "Increased contrast", query: "?contrast=more" },
  { label: "Increased contrast, light", query: "?contrast=more&mode=light" },
  { label: "Forced colours", query: "?forced=active" },
  { label: "RTL", query: "?dir=rtl" },
];
