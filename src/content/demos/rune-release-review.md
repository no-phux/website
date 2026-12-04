---
title: "Handle an approval prompt in Rune"
summary: "A workflow pauses for a decision, Rune flags it as Needs you, and you answer in the pane. The rest of the workspace stays in view."
publishedAt: "2026-12-03"
duration: 6
video: "/demos/rune-release-review/video.mp4"
poster: "/demos/rune-release-review/poster.webp"
captions: "/demos/rune-release-review/captions.vtt"
version: "Rune development build"
---

This is a capture of the native Phux Rune app connected to a local phux server. The
`storefront` workspace uses sample release, test, and preview output. Only the
release review accepts input, and approving it does not deploy anything.

At the start, the review script is waiting for keyboard input. It reports
`blocked` through [OSC 7501](https://docs.phux.sh/program-protocol#program-status-osc-7501),
which Rune shows as **Needs you** in the sidebar. Type `y` and press Enter to
answer; the script reports `done` and Rune clears the attention flag.

See [agent states](https://docs.phux.sh/agents#agent-states) for how phux tracks
coding agents, and [the terminal recording](/demos/program-status-osc7501) for the
same status protocol from the TUI and CLI.
