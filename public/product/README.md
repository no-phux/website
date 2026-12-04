# Workspace captures

Archived TUI and former Desktop screenshots. Both show the `default` workspace
for the `demo` user, with neutral session names and paths under
`/Users/demo/dev/phux`.

- `desktop-workspace.webp`: lossless WebP, 3088 × 1740.
- `tui-workspace.webp`: lossy WebP (`cwebp -q 92 -sharp_yuv -m 6`), 3088 × 1740, 370 KB. The lossless source is 858 KB; -sharp_yuv keeps coloured glyph edges clean.

The workspace was captured with Rune's headless `--snap` against a local phux server with a fresh
home and a `storefront` session. The release pane waits on a real input prompt
and emits OSC 7501; the test and preview panes display sample output. The video
was recorded from the same setup with Rune's `--video`. `rune-review-mobile.webp`
crops the release pane from that capture.

The drag reveal pairs the light Rune capture `rune-review-light.webp` with
`tui-release-review.webp`, captured with `phux rec --composited storefront`.
Both show the same release review fixture.

The homepage composition uses the light Rune capture and a phone capture of
the browser shell from phux commit `b71edf615` (`docs/assets/phone.webp`).
`browser-workspace.webp` comes from `docs/assets/web.webp` at the same commit.
The `reel/` assets are close-up edits of the original clips in
`../demos/rune-release-review`, `../demos/native-resource-rune`, and
`../demos/program-status-osc7501`. Each has a poster and captions timed to
the edit. The original recordings and written walkthroughs are on their
demo pages.
