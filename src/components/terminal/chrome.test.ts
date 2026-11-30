import { describe, expect, test } from "bun:test";
import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { Effect, Schema } from "effect";
import { renderStatic } from "../../ui/render";
import {
  PaneControls,
  SessionControls,
  TerminalHeader,
  TerminalInfo,
  TerminalOverlay,
  type IdentityView,
  type OverlayOptions,
  type PaneView,
  type TerminalPhase,
} from "../../ui/terminal/chrome";

// Static renders drop handlers, so these views never send a message.
const none = undefined as never;
const overlay: Omit<OverlayOptions<never>, "phase"> = {
  native: false,
  configured: true,
  authMessage: "",
  message: "The shell stopped safely.",
  warm: none,
  launch: () => none,
  beginAuth: () => none,
  release: none,
};
const paneMessages = { splitVertical: none, splitHorizontal: none, nextPane: none, closePane: none };

const overlayHtml = (options: Partial<OverlayOptions<never>> & { phase: TerminalPhase }) =>
  renderStatic("Overlay", (h) => TerminalOverlay(h, { ...overlay, ...options }) ?? h.span.class("no-overlay"));
const panesHtml = (panes: PaneView, error = "") =>
  renderStatic("Panes", (h) => PaneControls(h, { panes, error, ...paneMessages }));
const infoHtml = (options: {
  native: boolean;
  backend?: "native" | "edge";
  identity: IdentityView | null;
  live: boolean;
  focused: string;
  controls?: boolean;
}) =>
  renderStatic("Info", (h) =>
    TerminalInfo(h, {
      ...options,
      startupMs: null,
      children: options.controls
        ? [SessionControls(h, { phase: "live", identity: options.identity, release: none, logout: none })]
        : [],
    }),
  );

/** A harness that records which pane control sent which message. */
const PaneHarnessMessage = UiSchema.TaggedEnum({ Clicked: { control: Schema.String } });
const PaneHarness = Html.component({
  name: "PaneHarness",
  props: Schema.Struct({ count: Schema.Number, pending: Schema.Boolean }),
  model: Schema.Array(Schema.String),
  message: PaneHarnessMessage,
}).make({
  init: () => [],
  update: { Clicked: ($, { control }) => [...$.model, control] },
  view: (h, clicked) =>
    h.div.children(
      PaneControls(h, {
        panes: { count: h.props.count, focused: "1", pending: h.props.pending },
        error: "",
        splitVertical: PaneHarnessMessage.Clicked({ control: "split-vertical" }),
        splitHorizontal: PaneHarnessMessage.Clicked({ control: "split-horizontal" }),
        nextPane: PaneHarnessMessage.Clicked({ control: "next" }),
        closePane: PaneHarnessMessage.Clicked({ control: "close" }),
      }),
      h.output.children(clicked.join(",")),
    ),
});

describe("terminal presentation", () => {
  test.each([
    ["checking", "Checking access…"],
    ["unlock", "A Linux shell, right here."],
    ["idle", "Launch edge WASM shell"],
    ["connecting", "Opening your terminal…"],
    ["closed", "The shell stopped safely."],
    ["error", "Return to controls"],
  ] as const)("%s has an actionable state panel", async (phase, text) => {
    expect(await overlayHtml({ phase })).toContain(text);
  });
  test("live removes the overlay rather than obscuring terminal input", async () => {
    const html = await overlayHtml({ phase: "live" });
    expect(html).not.toContain("pterm-overlay");
    expect(html).toContain("no-overlay");
  });
  test("unconfigured preview is honest and has no launch button", async () => {
    const html = await overlayHtml({ phase: "idle", configured: false });
    expect(html).toContain("Live demo is not configured.");
    expect(html).not.toContain("<button");
  });
  test("an unconfigured demo's status reads Unavailable, never Ready", async () => {
    const header = (configured: boolean) =>
      renderStatic("Header", (h) => TerminalHeader(h, { phase: "idle", timeLeft: null, configured }));
    expect(await header(false)).toContain(">Unavailable<");
    expect(await header(false)).not.toContain(">Ready<");
    expect(await header(true)).toContain(">Ready<");
  });
  test("native sign-in keeps both providers, edge escape and limitations", async () => {
    const html = await overlayHtml({ phase: "unlock", native: true, authMessage: "Sign-in failed safely." });
    for (const text of ["Continue with GitHub", "Continue with Google", "Use instant edge shell", "five minutes", "network is blocked", 'role="alert"'])
      expect(html).toContain(text);
  });
  test("blocked embedded sign-in has a standalone recovery link without normal-state clutter", async () => {
    const blocked = await overlayHtml({
      phase: "unlock",
      native: true,
      authMessage: "Sign-in popup blocked. Open the standalone shell to continue.",
    });
    expect(blocked).toContain('href="/embed" target="_blank" rel="noopener noreferrer"');
    expect(blocked).toContain("Open standalone shell");
    expect(await overlayHtml({ phase: "unlock", native: true })).not.toContain("Open standalone shell");
  });
  test("every phase has a human-readable status", async () => {
    const phases: TerminalPhase[] = ["idle", "checking", "unlock", "connecting", "live", "closed", "error"];
    for (const phase of phases) {
      const html = await renderStatic("Header", (h) => TerminalHeader(h, { phase, timeLeft: null }));
      expect(html).toContain('aria-live="polite"');
      expect(html).not.toContain("undefined");
    }
  });
  test("pane cap disables both splits while navigation remains available", async () => {
    const html = await panesHtml({ count: 4, focused: "1", pending: false });
    expect(html).toMatch(/class="pterm-split-primary" aria-label="Split pane left\/right" title="Split left\/right" disabled(="")?>/);
    expect(html).toMatch(/aria-label="Split top\/bottom" title="Split top\/bottom" disabled(="")?>/);
    expect(html).toMatch(/aria-label="Next pane" title="Next pane">/);
    expect(html).toMatch(/aria-label="Close view" title="Close view">/);
  });
  test("compact toolbar keeps exact accessible names and decorative monoline icons", async () => {
    const html = await panesHtml({ count: 2, focused: "1", pending: false });
    expect(html).toContain('aria-label="Split pane left/right"');
    expect(html).toContain('aria-label="Split top/bottom"');
    expect(html).toContain('aria-label="Next pane"');
    expect(html).toContain('aria-label="Close view"');
    expect(html).not.toContain("Close pane");
    expect(html.match(/<svg /g)).toHaveLength(4);
    expect(html.match(/stroke-width="1.5"/g)).toHaveLength(4);
    expect(html.match(/aria-hidden="true" focusable="false"/g)).toHaveLength(4);
    expect(html).toContain("<span>Split pane</span>");
    expect(html.indexOf("pterm-split-primary")).toBeLessThan(html.indexOf("pterm-pane-count"));
    expect(html).toContain('class="pterm-pane-status" role="status"></span>');
  });
  test.each([
    [1, false, false, true],
    [2, false, false, false],
    [4, false, true, false],
    [2, true, true, true],
  ] as const)(
    "toolbar sends each control's own message and keeps disabled semantics at count %i, pending %s",
    (count, pending, splitsDisabled, navigationDisabled) =>
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(PaneHarness, { count, pending });
        const control = (name: string) => HtmlLocator.role("button", { name });
        s.expect(control("Split pane left/right"))
          .toBeDisabled(splitsDisabled)
          .expect(control("Split top/bottom"))
          .toBeDisabled(splitsDisabled)
          .expect(control("Next pane"))
          .toBeDisabled(navigationDisabled)
          .expect(control("Close view"))
          .toBeDisabled(navigationDisabled);
        const expected: string[] = [];
        const press = (name: string, sent: string, disabled: boolean) => {
          if (disabled) return;
          s.click(control(name));
          expected.push(sent);
        };
        press("Split pane left/right", "split-vertical", splitsDisabled);
        press("Split top/bottom", "split-horizontal", splitsDisabled);
        press("Next pane", "next", navigationDisabled);
        press("Close view", "close", navigationDisabled);
        s.expect(Locator.tag("output")).toHaveText(expected.join(","));
      }).pipe(Effect.scoped, Effect.runSync),
  );
  test("pane errors retain the status announcement", async () => {
    const html = await panesHtml({ count: 2, focused: "1", pending: true }, "Could not split this view.");
    expect(html).toContain('role="status">Could not split this view.</span>');
    expect(html).not.toContain("Updating panes…");
  });
  test("pending attach exposes explicit cancellation without repeated footer labels", async () => {
    const html = await renderStatic("Controls", (h) =>
      SessionControls(h, { phase: "connecting", identity: null, release: none, logout: none }),
    );
    expect(html).toContain("Cancel launch");
    expect(html).not.toContain("no network");
    expect(html).not.toContain("Sign out");
  });
  test("Info retains real, clearly named release and sign-out buttons", async () => {
    const identity = { provider: "github", display: "ui-test" };
    const html = await infoHtml({ native: true, identity, live: true, focused: "1", controls: true });
    expect(html).toContain('aria-label="Info &amp; shortcuts"');
    expect(html).toContain("Release session</button>");
    expect(html).toContain("Sign out</button>");
    expect(html).toContain("This demo is disposable");
    expect(html).not.toContain("<details open");
  });
  test("released sessions do not report a stale focused pane", async () => {
    const html = await infoHtml({ native: false, identity: null, live: false, focused: "2" });
    expect(html).not.toContain("Focused terminal");
  });
  test("Info reports actual edge fallback, not the requested Linux runtime", async () => {
    const html = await infoHtml({ native: true, backend: "edge", identity: null, live: true, focused: "1" });
    expect(html).toContain("Edge demo");
    expect(html).toContain("Limited demo commands, not a native Linux toolchain.");
    expect(html).toContain("This demo is disposable");
    expect(html).toContain("<details");
    expect(html).not.toContain("<details open");
  });
});
