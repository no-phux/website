# Workspace captures

The homepage preview links load muted clips only on interaction. `reel/desk.mp4`
and `reel/phone.mp4` were captured with the installed Phux Rune `--video`
renderer at 1180×660 and with `--phone` at 393×852 respectively. The latter
is Rune's phone form on macOS, not a recording from an iPhone. Both attach to
the same disposable owner socket running an ASCII orbit program and `phux ls
intake`. `reel/terminal.mp4` renders this fixture via `phux rec --composited`.
`reel/workspace.mp4` shows switching programs in the browser demo. These
previews are separate from the interactive WebAssembly session. `mercury.webp`
is a generated reflection texture used for the transition between views.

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

The homepage pairs these native captures below the local WebAssembly session. The `reel/` videos are close-up
edits of the original recordings in `../demos/rune-release-review`,
`../demos/native-resource-rune`, and `../demos/program-status-osc7501`.
Captions are timed to each edit. The site serves illustrated `/demos/<slug>/cover.svg`
posters and keeps the original recordings and written walkthroughs on the demo pages.

## Agents (`agents/`)

The captures in `agents/` show released software: phux 0.187.0, Phux Rune 0.1.102
(`--session api --realtime --snap … --size 900x540 --theme dark`), and the real
Claude Code 2.1.356, Codex 0.175.0, OpenCode 2.6.7, Pi 1.11.0, Oh My Pi 19.8.6 and
Grok 1.0.116, each with its phux integration installed by the commands its page
gives, on a disposable server with its own home directory. A small local stand-in
for the model API wrote the replies, so no account is involved; "Demo" in a status
line is that stand-in. What phux and the agents draw is theirs. Two sessions run in
each: `api` is mid-turn, `web` has asked to run `git push` (or, for Pi and Oh My Pi,
which run it without asking, has finished). `claude-code-phone.webp` is Rune's phone
view on macOS. The OpenCode timeline lab was off, which hides its launcher button.
The same files are in phux's `docs/assets`.
