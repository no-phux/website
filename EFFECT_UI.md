---
audience: contributors
stability: stable
last-reviewed: 2026-11-30
---
# Effect UI and Fluid on phux.sh

**TL;DR.** phux.sh renders all of its UI with Effect UI and the Fluid component
library (Fluid Functionalism, ported to Effect UI), server-rendered into Astro
pages, with lazily started islands. There is no React on the site: no React
packages, no `.tsx`/`.jsx` files, no `client:*` directives. Fluid's theme variables are set from the
phux tokens, so the components carry the phux identity.
[`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) holds the rest of the site's rules.

- **Packages.** `@effect/ui` and `@effect/ui-kit` at the `22128c6` preview
  (pkg.pr.new), `effect` 4.1.6, with the registry's dialog-keyboard patch
  (`patches/ui-kit-22128c6-dialog-keyboard.patch`, `patchedDependencies`).
  The Fluid registry cohort `0.1.0-effect-ui-preview.36` is vendored verbatim in
  `src/vendor/effect-ui/fluid/` (MIT, `NOTICE` kept). Never edit it: recolour it
  through `src/styles/fluid-theme.css`, and replace it by re-adding the registry.
  Vendored files are outside the style-literal ratchet (`VENDOR_ROOTS`).
  Effect UI's component types need `exactOptionalPropertyTypes`; `src/ui`,
  the feature island entries, and server renderers compile under `tsconfig.effect-ui.json` as well
  (`scripts/typecheck.ts` runs both projects).
- **Rendering.** Astro owns the document; Effect UI renders the UI in it.
  `src/ui/render.ts` server-renders at build time: `renderStatic` (HTML, no
  script), `renderIsland` (HTML plus the state hydration adopts) and
  `renderClientOnly` (a fallback the browser mounts over). Every render sits
  in a `[data-fluid]` box with `display: contents`. The recipes are under
  **Patterns** below.
- **Loading.** `src/ui/client.ts` and `src/ui/island-loader.ts` hold no
  Effect code (about 5 KB). Each island's entry, and the Effect runtime it
  pulls in, loads only when the island starts, at the time its
  `data-fluid-load` names (`eager`, `idle`, `visible`, `interaction`,
  `manual`; `src/ui/islands.ts`). `SiteNav` starts on `interaction` (the
  first pointer or focus over the bar), `Consent` is `manual` (client.ts
  starts it when the browser is idle for a visitor with no standing choice,
  or when a "Privacy choices" control is used), `CopyCommand` and
  `InstallDock` are `eager` because they are the page's content. A visitor
  who has chosen (or sends Global Privacy Control) loads no Effect runtime on
  a page without an eager island. When a client-side navigation (the docs'
  `ClientRouter`) swaps an island out, client.ts stops it, which closes its
  Scope and runs every mount's release.
- **Islands.** `SiteNav` (the top bar: real links, Fluid's gliding hover),
  `Consent` (the analytics card; "Privacy choices" controls reach it as the
  `phux:consent-open` document event), `CopyCommand` (Fluid `InputCopy` for
  every install command), and `InstallDock` (Fluid `Tabs` over CLI, Rune and
  Mobile, with the iPhone beta request as a Command; the device-aware hero picks
  a target with `phux:install-target`), and `Playground` (the landing's
  browser-local multiplexer: an `Html.component` island whose engine mount owns
  the DOM events, synchronous store, `window.phuxDemo` and WebMCP tools while
  the view renders the script-free frame and every hydrated update). A request sent to `Consent` or
  `InstallDock` before it listens is kept in the feature's event module and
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
- **Feature islands.** Views, browser entries, server renders, and CSS live together:
  - *Docs reader* (`src/features/docs/reader/`): `DocsReader` (`idle`: top
    bar, nav and scroll-spied outline, Light/Dark/System, the drawer, search in
    Fluid's `CommandMenuDialog`), `DocsPageActions` (`eager`, so a Copy click
    never lands before it listens), `DocsAgentStart` (`eager`, for the same
    reason) and `DocsCodeCopy` (`idle`; its buttons exist only once it runs). `src/features/docs/reader/reader-keys.ts` holds no
    Effect code: it hears `/`, ⌘K/Ctrl-K and the search and menu buttons from
    first paint and starts `DocsReader` at once; a request made while it loads
    is kept (`phux:docs-reader`, `reader-events.ts`).
  - *Terminal* (`src/features/terminal/`):
    `HeroDemo` (`visible`; the terminal itself is a `Component.lazy` chunk
    loaded on hover/focus intent or launch), `PhonePair` (client-only) and
    `StandaloneTerminal` (`/embed`, `eager`). `PhuxTerminal` takes slots, so it
    cannot be an island root (Effect UI fails the render); `StandaloneTerminal`
    wraps it for that reason. `/embed` imports only `island-loader.ts`, never
    `client.ts`, so the embedded page carries no consent card or measurement.
    Their stylesheets (`HeroDemo.css`, `tour/tour.css`, `PhuxTerminal.css`,
    `PhonePair.css`) are imported by the pages that render them (`/`,
    `/embed`, `/phone`), not by the island modules: `island-loader.ts` globs
    every island entry, so a CSS import there would link on every page.
  - *Landing playground* (`src/features/playground/`): `Playground` (`eager`)
    over `scenario.ts`'s pure transitions. `store.ts` keeps the synchronous
    answer for the terminal and external callers; `browser.ts` runs one
    `engineMount` on the island root for DOM events, `window.phuxDemo`, WebMCP
    and state sync back into the view.
  - *Motion explainer* (`src/features/motion/`): `PhuxExplainer` (`visible`)
    over the pure `Diagram(h, …)` view.
  - *vgpu light lab* (`src/features/light-lab/`): `VgpuLab`
    (`eager`, client-only). `/concepts/vgpu` and `/prototype/vgpu` both use
    `LightLab.astro` for the markup, style order, and island startup. It calls
    `scheduleIslands()` directly, which keeps consent-gated analytics
    off the concept page and out of the homepage's live-workspace iframe.

  Engines (ghostty-vt, three and vgpu, canvas loops, the demo WebSocket) are
  driven from these components through `engineMount`. `h.noscript` does not
  exist (Effect UI writes only text inside `<noscript>`), so a no-JavaScript
  note in an island's area goes in its server-render wrapper. Effect UI
  renders in a scheduler task, not synchronously, so browser tests wait for
  the next render after an interaction instead of reading at once.
- **Intentionally native.** The pairing page `/connect` (it carries
  a bearer token, loads no script and only the standalone tokens), the privacy
  policy's tables (its tests read them from the source; they take Fluid's table
  look in `privacy.css`), the `<details>` disclosures that must work without
  JavaScript, and the comparison slider (a native range input with tested
  pointer, touch and keyboard behaviour). The terminal chrome, the motion
  explainer's controls and the vgpu lab keep native elements in their own
  art-directed look rather than Fluid primitives; the verify scripts pin their
  touch targets and roles.


## Patterns

There is one way to do each of these. Follow it rather than adding a variant.

### Static UI in an Astro page

Write the view as a function of `h` (`<M>(h: Html.H<M>, options) => builder`)
so islands can use it too, and render it in frontmatter with `renderStatic`:

```astro
---
import { wordmarkHtml } from "../ui/wordmark";   // renderStatic("Wordmark", (h) => Wordmark(h), { inline: true })
const wordmark = await wordmarkHtml({ decorative: true });
---
<a class="brand" href="/" aria-label="phux"><Fragment set:html={wordmark} /></a>
```

Pass `{ inline: true }` when the render sits in phrasing content (a link, a
span): the wrapper is then a `<span>`. The wrapper has `display: contents`,
so a parent's flex or grid lays out the view's own root; it does break a
child combinator (`.brand > .x`), so style the view's root class instead. In
an island's view, call the view function directly (`Wordmark(h)`); there is
no wrapper there.

### An interactive island

One island is three pieces, all in files the island owns; no shared file
changes when an island is added.

1. **The view**, under `src/features/<feature>/`: an `Html.component` with a
   `props` Schema. Browser-only work is
   a `Command.Service` (provided by a browser Layer) or a mount.
2. **The entry**, `<Name>.island.ts` in the same feature, named exactly as the
   island (PascalCase). Its default export is
   `defineIsland(Component, browserLayer)` from `src/ui/island.ts`; the type
   requires the Layer when the component needs services. The island loader finds
   entries by file name (`import.meta.glob`), and each loads as its own chunk.
3. **The server render**, in the feature's Astro markup or a server module
   shared by its callers:

   ```ts
   renderIsland("Name", HtmlServer.renderToHtml(Component, props, islandOptions("Name")).pipe(
     Effect.provide(serverStubLayer)), { load: "visible" })
   ```

   or, when the first frame needs the browser (a WebGPU canvas, a terminal
   emulator), `renderClientOnly("Name", Component, props, { load, fallback })`,
   where `fallback` is static HTML (the no-JavaScript content). Then
   `<Fragment set:html={html} />` in the page, and the page loads
   `src/ui/client.ts` (`<script>import "../ui/client.ts";</script>`; BaseLayout
   and the docs layout already do).

Pick the latest `load` that still serves the visitor: `eager` only for the
page's own content above the fold, `visible` for anything below it,
`interaction` for polish over markup that already works, `idle` for work
nobody waits for, `manual` when code decides (`startIsland`). The render
throws on a name that is not PascalCase or an unknown load, and
`scripts/effect-ui-islands.test.ts` ensures rendered names match unique feature entries.

### An imperative engine

A canvas loop, WebGPU scene, the ghostty-vt terminal or a WebSocket client
belongs to the element that shows it, as an `engineMount`
(`src/ui/engine.ts`), never as module state or a document-level singleton:

```ts
const RunTerminal = engineMount("RunTerminal", { args: { url: Schema.String } }, {
  acquire: async (host: HTMLElement, { url }, emit: (event: TerminalEvent) => void) => startTerminal(host, url, emit),
  update: (terminal, { url }) => terminal.reconnect(url),   // optional
  release: (terminal) => terminal.dispose(),
});
// view:
h.div.class("terminal").onMount(RunTerminal({ url }).pipe(Mount.map((event) => Message.Terminal({ event }))))
```

`acquire` runs once the element is in the document (never on the server),
may be async (a WASM or GPU load), and gets `emit` for engine events, which
the view maps to messages. `update` runs on each later change of the args.
`release` runs when the element leaves: its component stops rendering it, or
the island stops. An element that leaves while `acquire` is still loading is
released as soon as the load finishes. Reduced motion, visibility and
pointer input are args or messages, not globals the engine reads on its own.
`scripts/effect-ui-engine.test.ts` pins this lifecycle.
