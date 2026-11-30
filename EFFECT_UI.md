---
audience: contributors
stability: stable
last-reviewed: 2026-11-30
---
# Effect UI and Fluid on phux.sh

**TL;DR.** phux.sh renders its UI with Effect UI and the Fluid component
library (Fluid Functionalism, ported to Effect UI), server-rendered into Astro
pages, with four hydrated islands. Fluid's theme variables are set from the
phux tokens, so the components carry the phux identity. Terminal, canvas and
documentation chrome stay React and take Fluid's tokens.
[`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) holds the rest of the site's rules.

- **Packages.** `@effect/ui` and `@effect/ui-kit` at the `22128c6` preview
  (pkg.pr.new), `effect` 4.1.6, with the registry's dialog-keyboard patch
  (`patches/ui-kit-22128c6-dialog-keyboard.patch`, `patchedDependencies`).
  The Fluid registry cohort `0.1.0-effect-ui-preview.36` is vendored verbatim in
  `src/vendor/effect-ui/fluid/` (MIT, `NOTICE` kept). Never edit it: recolour it
  through `src/styles/fluid-theme.css`, and replace it by re-adding the registry.
  Vendored files are outside the style-literal ratchet (`VENDOR_ROOTS`).
  Effect UI's component types need `exactOptionalPropertyTypes`; `src/ui` and
  everything it imports compile under `tsconfig.effect-ui.json` as well
  (`scripts/typecheck.ts` runs both projects).
- **Rendering.** Astro owns the document; Effect UI renders the UI in it.
  `src/ui/render.ts` server-renders at build time. `renderStatic` returns HTML
  with no script (Fluid link buttons, submit buttons, fields, badges, tables:
  `src/ui/fluid.ts`, `src/ui/home.ts`). `renderIsland` adds the component's
  state and props, and `src/ui/client.ts` hydrates each `[data-fluid-island]`
  with its own module, so a page loads only the islands it starts. Island
  renders live in `src/ui/server.ts`, components in `src/ui/islands/`. Every
  render sits in a `[data-fluid]` box with `display: contents`.
- **Loading.** `src/ui/client.ts` holds no Effect code (about 5 KB). The
  runtime and hydration (`src/ui/hydrate.ts`, about 100 KB gzipped) load only
  when an island starts. Islands that only polish markup that already works
  start late: `SiteNav` on the first pointer or focus over the bar, and
  `Consent` when the browser is idle for a visitor with no standing choice, or
  when a "Privacy choices" control is used. A visitor who has chosen (or sends
  Global Privacy Control) loads no Effect runtime on a page without a
  `CopyCommand` or `InstallDock`, which start at once because they are the
  page's content.
- **Islands.** `SiteNav` (the top bar: real links, Fluid's gliding hover),
  `Consent` (the analytics card; "Privacy choices" controls reach it as the
  `phux:consent-open` document event), `CopyCommand` (Fluid `InputCopy` for
  every install command), and `InstallDock` (Fluid `Tabs` over CLI, Rune and
  Mobile, with the iPhone beta request as a Command; the device-aware hero picks
  a target with `phux:install-target`). A request sent to `Consent` or
  `InstallDock` before it listens is kept (`src/ui/islands/*-events.ts`) and
  read when it starts. The dock's panels and notes share one grid cell, so a
  target switch never moves the dock; targets switch on click, focus or arrow
  keys as Fluid's Tabs do (hover moves only the highlight, where the old dock
  previewed a target on hover). The landing's dock and `/more`'s static
  `MobileAccessForm` are two renders of the same iPhone request, sharing
  `#beta-form`, `#beta-email` and `.install-trap`; `scripts/check-publish.sh`
  pins both. Links and native forms inside them work
  before hydration; copies go through `navigator.clipboard`, so consented
  install-copy measurement still counts them.
- **Theme knobs.** Mode is light/dark/system: marketing follows the system,
  the reader its Light/Dark/System selector. Accent: `--fluid-accent` is
  `accent.accent` (metal ink, no blue tint). Fonts: Inter (`font.ui`) for text
  and headings, Paper Mono for code. Shape: `rounded` (Tailwind's `rounded-lg`
  items and `rounded-xl` containers). Size: `default`.
- **Mapping** (`src/styles/fluid-theme.css`): surfaces 1–4 are `layer.ground`,
  `layer.sidebar`, `layer.raised`, `layer.overlay`, and 5–8 share
  `layer.overlay` (Fluid's shadow ladder carries their depth);
  `foreground`/`muted-foreground` are `text.text`/`text.dim`; hover, active,
  selected and the secondary tint are the phux washes; `border` is
  `border.base`; destructive, info, success and warning are the status tones;
  `--focus-ring` is `border.focus`. Fluid's own shadow ladder and springs are
  used as shipped.
- **Type.** Fluid's scale, in rem on the phux sizes so browser text size still
  applies: Display 28/34 (`type.display`), Title 16/22 (`type.lead` size),
  Subtitle 14/20 (`type.body` size), Body 13/20 (`type.label` size), Caption
  12/16, Micro 11/14. No uppercase, no letter-spacing, no text opacity;
  headings balance and paragraphs wrap pretty; numbers in tables are tabular.
  This replaces the earlier tracked, uppercased labels. Two exceptions stay:
  the wordmark keeps its drawn tracking (identity), and long-form reading
  (marketing ledes, the privacy policy, the documentation column) keeps the
  `lead` size for a comfortable measure; marketing headlines stay fluid between
  `display` and 3rem.
- **Motion.** Fluid's springs as shipped (fast 80/60 ms, moderate 160/120 ms,
  slow 240/160 ms, bounce .12); components never set their own timing. Reduced
  motion removes travel and scale. The site's own transitions keep the phux
  spring tokens.
- **Accessibility floors kept over Fluid.** Focus is the site's single outline
  ring (`border.focus`, unlayered in `global.css`, so it wins over Fluid's
  `outline-none`); on coarse pointers every Fluid control is at least
  `space.touch_min` tall; phux contrast, forced-colours and reduced-motion
  token maps apply unchanged. Element defaults in `global.css` (`a`, `pre`,
  `code`) sit in Tailwind's `base` layer so Fluid's utilities override them.
- **Intentionally React.** Domain renderers that are not UI-kit components:
  the ghostty-vt terminal emulator and `PhuxTerminal`, the `HeroDemo` terminal
  canvas, `PhonePair`, the illustrated tour, the motion explainer, the vgpu
  light lab (and its install hook), and the documentation chrome, which is
  Fumadocs. They take Fluid's tokens (surfaces, shadows, hover, the Fumadocs
  palette in `reader/tokens.css`) rather than Fluid components, because each
  owns a canvas, a protocol client or a third-party engine that Effect UI would
  only wrap. **Intentionally native:** the pairing page `/connect` (it carries
  a bearer token, loads no script and only the standalone tokens), the privacy
  policy's tables (its tests read them from the source; they take Fluid's table
  look in `privacy.css`), the `<details>` disclosures that must work without
  JavaScript, and the comparison slider (a native range input with tested
  pointer, touch and keyboard behaviour).

