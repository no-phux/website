# FUMADOCS.md — docs shell: Fumadocs-on-Astro decision record

> Decision, recorded 2026-08-05. The docs were a hand-rolled Astro shell
> (`DocsLayout.astro` + `src/lib/docs.ts` + seven per-section routers). They
> worked, but had no search, no page TOC, and no batteries. This file records
> what we chose and why; the code should match it. If they diverge, this file
> wins (or this file is wrong — fix it here first).

## The decision

**Keep Astro. Adopt Fumadocs *on top of it*, for the docs pages only.**

- Astro stays the whole-site framework. No Next.js, no replatform. The landing
  (`/`) and `/embed` keep their zero-JS Astro rendering, and the live
  terminal island (`<PhuxTerminal>`) is untouched.
- Fumadocs replaces the hand-rolled docs chrome — sidebar, breadcrumbs,
  prev/next, "view source" — with its own `DocsLayout`/`DocsPage`, and adds the
  three things we were missing: **full-text search**, **per-page TOC**, and the
  Fumadocs markdown component kit (callouts, tabs, generated anchors, Shiki
  code via `rehypeCode`).
- The content pipeline stays ours. `scripts/sync-docs.ts` remains the single
  source of truth that pulls from the enclosing phux repository (`../docs`,
  including `../docs/adr`) into
  `src/content/docs/_synced/`; Fumadocs consumes that as an Astro content
  collection through a small `src/features/docs/source.ts` adapter.
- The deploy stays **fully static** (Cloudflare Pages, `bun run build`, no
  adapter). Search runs client-side off a pre-built index emitted at build time.

## Why Fumadocs, not a framework swap

(Historical: section 5b replaced the React reader with Effect UI and dropped
`fumadocs-ui`; the site has no React now.) Fumadocs is framework-agnostic and
ships an official Astro path (React islands rendering `fumadocs-ui`). We already have Astro + React islands + Tailwind 4, so
the integration is additive: install `fumadocs-core` + `fumadocs-ui`, adapt
content collections, theme it. The only real cost is that the docs chrome
becomes a client-hydrated React island where it used to be server-rendered
HTML — an acceptable trade for search + TOC, and the content body itself stays
server-rendered Astro output.

We are **not** adopting Fumadocs' default SaaS look. The theme is overridden to
the phux palette (see "Themeing" below).

## What stays untouched

- `src/pages/index.astro` (landing), `src/pages/embed.astro`
- `src/features/terminal/` and `src/lib/phux-web/`
- `worker/**`, `edge/**`, the `/embed` status handshake with phall.io
  (`PhuxDeck.astro`), and the `wss` demo URL config (`PUBLIC_PHUX_DEMO_WS`)
- Pathnames: `/docs`, `/quickstart`, `/quickstart/install`, `/wire/l1`, ...,
  `/decisions/adr-0017` stay the same. The docs host is `docs.phux.sh`;
  `phux.sh` 301s those paths across. `/overview` is the docs landing.

## What changes

### 1. Content layout (`scripts/sync-docs.ts` + `src/content.config.ts`)

Fumadocs wants file-system-shaped folders with `folder/index.md` and a
`meta.json` per folder. The sync script is extended so each section README that
also has children writes `prefix/index.md` instead of `prefix.md`, and each
section folder gets a `meta.json` (`title` + explicit `pages` order derived from
the existing discovery/nav-order logic). The glob loader's `generateId`
normalizes `prefix/index` → `prefix`, so slugs and URLs are **unchanged**.

### 2. Source adapter (`src/features/docs/source.ts`)

`loader({ source: { files } })` from `fumadocs-core/source`, fed from the `docs`
+ `meta` collections. Page paths come straight from the (normalized) entry ids,
so the page tree matches the URL tree exactly.

### 3. Routing

The seven per-section routers (`docs/index.astro`, `concepts/[...slug].astro`,
`wire/[...slug].astro`, …) collapse into **one** catch-all
`src/pages/[...slug].astro` that renders `Fumadocs Docs` island. Static pages
(`/`, `/embed`, `/overview`) take precedence over the catch-all; unknown slugs
404. `/overview` is excluded from `getStaticPaths` so it does not collide.

### 4. Search

Static client (`fumadocs-core/search/client/orama-static` /
`staticClient`), which fetches `/api/search`. An `astro:build:done` hook in
`astro.config.mjs` builds the index from the synced docs with
`createFromSource(source).export()` and writes `dist/api/search.json` — pure
static, no server endpoint, no adapter.

### 5. Themeing

The reader is themed from the reader tokens in `src/features/docs/reader/styles/tokens.css`
(paper, ink, one warm accent; Light, Dark and System), the brand reader variant,
through Fluid's theme variables. There is no `fumadocs-ui` theme any more (see 5b).
See DESIGN_SYSTEM.md and EFFECT_UI.md for the mapping.

### 5a. Reader chrome (2026-10-21)

> Historical: superseded by 5b. The React files named here (`Docs.tsx`,
> `ReaderNav.tsx`, `search.tsx`) no longer exist.

The docs chrome is no longer Fumadocs' `DocsLayout`/`DocsPage`. Their defaults
(collapsible folders, breadcrumb, right-hand TOC rail, header bars) fought the
calm single-column reader we want, and overriding them cost more CSS than the
shell itself. `src/components/docs/Docs.tsx` now renders a small reader shell
inside Fumadocs' `RootProvider` and keeps using Fumadocs for what it is good at:

- the page tree (`source.getPageTree()`), rendered by `ReaderNav.tsx` as quiet
  labelled groups from `---Label---` separators, plus `findNeighbour` for
  previous/next;
- the heading observer (`AnchorProvider`, `TOCItem`, `useActiveAnchor` from
  `fumadocs-core/toc`) for the scroll-spied outline nested under the active page;
- the search provider, ⌘K hotkey, static index, and dialog components, restyled
  in `search.tsx`; `/` is added by the shell.

Navigation `meta.json` is one flat root list generated from the catalog by
`scripts/docs-output.ts` (separators per group, `...reference` extracted in
place), so there are no virtual folders and every URL is unchanged.

### 5b. Effect UI reader, no React (2026-11-30)

The reader no longer uses `fumadocs-ui` or React. Fumadocs' `loader` (in
`fumadocs-core/source`) imports React, so it went too; what stays of Fumadocs
is React-free: the markdown plugins (`rehypeCode`, `remarkHeading`,
`structure`), the page-tree helpers (`findNeighbour`, `flattenTree`,
`findPath`), the search server's `initAdvancedSearch` export, and the static
search client (`orama-static`).

- **Page tree.** `src/features/docs/docs-tree.ts` builds the tree from the pages and
  their `meta.json` with the rules the docs use (separators, `...folder`,
  `...`, `!name`, folder indexes), in Fumadocs' `Root` shape. It matches the
  old loader's tree exactly; `src/features/docs/source.ts` feeds it from the content
  collections and `scripts/build-search.mjs` from the synced files, so
  `api/search.json` is byte-identical to the loader's.
- **Chrome.** `src/features/docs/reader/Reader.astro` renders the article, header
  and footer as static HTML around three Effect UI islands
  (rendered by `src/features/docs/reader/render.ts`):
  `DocsReader` (top bar, sidebar with the scroll-spied outline, Light/Dark/
  System theme, the navigation drawer as ui-kit's `Dialog`, and search in
  Fluid's `CommandMenuDialog`), `DocsPageActions` (copy as Markdown, view
  Markdown, view source) and `DocsCodeCopy` (copy controls on the static code
  blocks). The overview's agent handoff is `DocsAgentStart`; the rest of the
  overview is static (`src/features/docs/reader/views.ts`).
- **Loading.** `DocsPageActions` and the overview's `DocsAgentStart` start at
  once (a press must never land before they listen); the reader and code copy
  start when the browser is idle. `src/features/docs/reader/reader-keys.ts` (no Effect code) hears
  `/`, ⌘K/Ctrl-K and the search and menu buttons from first paint, and starts
  the reader at once for them; a request made while it loads is kept
  (`reader-events.ts`) and opens search or the drawer exactly once.
- **Focus.** The search and menu buttons are ui-kit `DialogTrigger`s, so
  closing a dialog returns focus to the button that opened it in every
  browser (WebKit included, which never focuses a clicked button).

### 6. Housekeeping

`src/lib/docs.ts` and `src/layouts/DocsLayout.astro` are deleted (their job is
Fumadocs' now). Nav/footer copy moves into the Fumadocs chrome. `CONTENT.md`
and `DEPLOY.md` notes that reference the old layout stay accurate (URLs don't
change).

### 5c. A main path and shelves (2026-12-22)

The sidebar no longer lists every page. The page tree is unchanged (all pages, in
group order: search, llms-full.txt and routes read it); the reader shows the main
path plus the current shelf (`readerGroups`, `neighbours` in `reader/nav.ts`), so
`findNeighbour` is no longer used.

## Risks / trade-offs

- Astro is bumped to v7 (Fumadocs' Astro path tracks it). The Effect UI islands
  and Tailwind 4 must still build — verified by `astro check` + `astro build` before
  merge.
- The docs chrome is server-rendered Effect UI; its islands (section 5b)
  hydrate on the client. Content itself remains server-rendered.
- Fumadocs moves fast (the search engine flipped from Orama to ZBSearch under
  the same client API). We pin to installed versions and adapt.
- `_synced/` stays gitignored + regenerated; `meta.json` files are generated by
  `sync-docs.ts`, never hand-edited.

## Agent surfaces

- `/<slug>.md` — each page as Markdown (`src/pages/[...slug].md.ts`).
- `/llms-full.txt` — every page in sidebar order (`src/pages/llms-full.txt.ts`).
- `/search.json?q=` — the ten best-matching sections as JSON, or every section
  without `q`. The build hook writes `api/sections.json` from the same
  structured data as the Fumadocs index, with each section's `linkShare` (how
  much of it is a list of links to other pages); `host/search.ts` ranks it and
  puts link lists below the pages they point at.
- `/og/<slug>.png` — per-page social cards drawn with sharp
  (`src/pages/og/[...slug].png.ts`); the landing keeps `/og.png`.

## Future (not now)

- Tag filters on search, i18n, Layout Tabs if a second doc tree ever appears.
