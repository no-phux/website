/**
 * Server renders of the site-wide Effect UI islands, for Astro frontmatter
 * (a page's own islands keep their renders beside them; EFFECT_UI.md). Kept apart
 * from the island modules so the browser bundles never take in the server
 * renderer. The stub Layers satisfy each render's requirements: no Command
 * runs on the server.
 */
import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { InputCopy, InputCopyWrite, type InputCopyProps } from "../vendor/effect-ui/fluid/input-copy.ts";
import { Consent, ReadConsent, RecordConsent, ReturnConsentFocus } from "./islands/consent.ts";
import { InstallDock, ReadRequestedTarget, RequestBeta, type InstallDockProps } from "./islands/install-dock.ts";
import { SiteNav, type SiteNavProps } from "./islands/site-nav.ts";
import { islandOptions, renderIsland } from "./render.ts";

const copyServerLayer = InputCopyWrite.toLayer(() => Effect.never);
const consentServerLayer = Layer.mergeAll(
  ReadConsent.toLayer(() => Effect.never),
  RecordConsent.toLayer(() => Effect.void),
  ReturnConsentFocus.toLayer(() => Effect.void),
);

export const renderSiteNav = (props: SiteNavProps) =>
  renderIsland("SiteNav", HtmlServer.renderToHtml(SiteNav, props, islandOptions("SiteNav")), { load: "interaction" });

export const renderConsent = (details: string) =>
  renderIsland(
    "Consent",
    HtmlServer.renderToHtml(Consent, { details }, islandOptions("Consent")).pipe(Effect.provide(consentServerLayer)),
    // src/ui/client.ts starts it: when idle for an undecided visitor, or on "Privacy choices".
    { load: "manual" },
  );

/** A shell command with Fluid's copy control (InputCopy). */
export const renderCopyCommand = (props: InputCopyProps) =>
  renderIsland(
    "CopyCommand",
    HtmlServer.renderToHtml(
      InputCopy,
      { variant: "button", ...props, className: `copy-command ${props.className ?? ""}`.trim() },
      islandOptions("CopyCommand"),
    ).pipe(Effect.provide(copyServerLayer)),
  );

export const renderInstallDock = (props: InstallDockProps) =>
  renderIsland(
    "InstallDock",
    HtmlServer.renderToHtml(InstallDock, props, islandOptions("InstallDock")).pipe(
      Effect.provide(
        Layer.mergeAll(copyServerLayer, RequestBeta.toLayer(() => Effect.never), ReadRequestedTarget.toLayer(() => Effect.never)),
      ),
    ),
  );
