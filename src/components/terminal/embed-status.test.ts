import { describe, expect, test } from "bun:test";
import {
  EMBED_RELEASE_CHORD,
  isEmbedReleaseChord,
  postEmbedClose,
  postEmbedRelease,
  postEmbedSession,
  postEmbedStatus,
  type ChordKey,
} from "./embed-status";

describe("embed status messages", () => {
  test("posts only to the exact validated parent origin", () => {
    const messages: unknown[] = [];
    const parent = {
      postMessage(message: unknown, targetOrigin: string) {
        messages.push({ message, targetOrigin });
      },
    };
    expect(
      postEmbedStatus(parent, "https://phall.io/work", "https://phall.io", "live"),
    ).toBe(true);
    expect(messages).toEqual([
      {
        message: {
          source: "phux-embed",
          type: "phux:status",
          status: "live",
        },
        targetOrigin: "https://phall.io",
      },
    ]);
  });

  test("rejects missing, malformed, and different referrer origins", () => {
    const parent = { postMessage() {} };
    expect(postEmbedStatus(parent, "", "https://phall.io", "loading")).toBe(false);
    expect(
      postEmbedStatus(parent, "https://evil.example", "https://phall.io", "error"),
    ).toBe(false);
    expect(postEmbedStatus(parent, "https://phall.io", "*", "live")).toBe(false);
    expect(postEmbedStatus(parent, "https://phall.io", "https://phall.io", "unlock")).toBe(
      true,
    );
  });
});

describe("embed session messages", () => {
  test("posts only to the exact validated parent origin", () => {
    const messages: unknown[] = [];
    const parent = {
      postMessage(message: unknown, targetOrigin: string) {
        messages.push({ message, targetOrigin });
      },
    };
    expect(
      postEmbedSession(parent, "https://phall.io/work", "https://phall.io", {
        backend: "edge",
        expiresAt: 1_800_000_000_000,
        fallbackReason: "auth-required",
      }),
    ).toBe(true);
    expect(messages).toEqual([
      {
        message: {
          source: "phux-embed",
          type: "phux:session",
          backend: "edge",
          expiresAt: 1_800_000_000_000,
          fallbackReason: "auth-required",
        },
        targetOrigin: "https://phall.io",
      },
    ]);
  });

  test("rejects missing, malformed, and different referrer origins", () => {
    const parent = { postMessage() {} };
    expect(
      postEmbedSession(parent, "", "https://phall.io", {
        backend: "edge",
        expiresAt: 1,
      }),
    ).toBe(false);
    expect(
      postEmbedSession(parent, "https://evil.example", "https://phall.io", {
        backend: "edge",
        expiresAt: 1,
      }),
    ).toBe(false);
  });

  test("posts normalized close data only to the validated parent", () => {
    const messages: unknown[] = [];
    const parent = {
      postMessage(message: unknown, targetOrigin: string) {
        messages.push({ message, targetOrigin });
      },
    };
    expect(
      postEmbedClose(parent, "https://phall.io", "https://phall.io", {
        code: 4005,
        category: "expired",
        wasClean: true,
      }),
    ).toBe(true);
    expect(JSON.stringify(messages)).not.toContain("reason");
  });
});

describe("embed release chord", () => {
  const key = (overrides: Partial<ChordKey> = {}): ChordKey => ({
    code: "KeyX",
    ctrlKey: true,
    shiftKey: true,
    altKey: false,
    metaKey: false,
    isComposing: false,
    ...overrides,
  });

  test("is Ctrl+Shift+X by physical key and nothing near it", () => {
    expect(EMBED_RELEASE_CHORD).toBe("Control+Shift+X");
    expect(isEmbedReleaseChord(key())).toBe(true);
    // Ctrl+X (readline, emacs), phux's Ctrl+a prefix, phux-web's own chords.
    expect(isEmbedReleaseChord(key({ shiftKey: false }))).toBe(false);
    expect(isEmbedReleaseChord(key({ code: "KeyA" }))).toBe(false);
    expect(isEmbedReleaseChord(key({ code: "KeyC" }))).toBe(false);
    expect(isEmbedReleaseChord(key({ code: "KeyF" }))).toBe(false);
    expect(isEmbedReleaseChord(key({ ctrlKey: false }))).toBe(false);
    expect(isEmbedReleaseChord(key({ altKey: true }))).toBe(false);
    expect(isEmbedReleaseChord(key({ metaKey: true }))).toBe(false);
    expect(isEmbedReleaseChord(key({ isComposing: true }))).toBe(false);
  });

  test("posts exactly { source, type } to the validated parent only", () => {
    const messages: unknown[] = [];
    const parent = {
      postMessage(message: unknown, targetOrigin: string) {
        messages.push({ message, targetOrigin });
      },
    };
    expect(postEmbedRelease(parent, "https://phall.io/shell", "https://phall.io")).toBe(true);
    expect(messages).toEqual([
      {
        message: { source: "phux-embed", type: "phux:release" },
        targetOrigin: "https://phall.io",
      },
    ]);
    expect(postEmbedRelease(parent, "", "https://phall.io")).toBe(false);
    expect(postEmbedRelease(parent, "https://evil.example/shell", "https://phall.io")).toBe(false);
    expect(postEmbedRelease(parent, "https://phall.io", "*")).toBe(false);
    expect(messages).toHaveLength(1);
  });
});
