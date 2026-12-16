# phux history

From the website root, with a full phux checkout, Node 24, local Google Chrome
and FFmpeg (libx264, libvpx-vp9):

```sh
bun install --frozen-lockfile
node scripts/gitviz/render.mjs ../phux bf75957cd897e71ce4170a7e5e8c9c6013616533
node scripts/gitviz/render.mjs ../phux bf75957cd897e71ce4170a7e5e8c9c6013616533 ~/phux-promo.mp4
```

The first command after install writes `public/gitviz/history` as a 640² PNG,
12 s 640² H.264 and VP9 loops at 24 fps, and a 300² 10 fps GIF. Set
`STILL_ONLY=1` to preview. The optional output path selects the local-only
50 s 1080×1920 30 fps promo with the PHUX Grid end card. Replace the SHA
with `origin/main` to refresh; update the snapshot copy in `History.astro`.

Git supplies every reachable commit in reverse topological order. The HUD
keeps the latest committer day reached. Silver follows first parents; each
additional parent gets a seeded fan from its first-parent root on main to the
merge. An octopus counts once. Spacing expands at merges; strand count,
projection and color are artistic. Paper Mono, campaign orange, ice, mint
and violet sit on the wordmark's dark ink. Rendering uses a local canvas,
with no runtime graph code or external assets on the page.
