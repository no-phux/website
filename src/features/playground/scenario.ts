export const PLAYGROUND = {
  path: "/#live-workspace",
  manifest: "/playground.json",
  description: "One browser-local PHUX session with a live registry, sandboxed programs and three views. Split right or down, drag panes, or swap with the next pane.",
  actions: ["split", "below", "swap", "next", "zoom", "close", "pause", "reset", "detach", "attach"],
  tools: { snapshot: "phux_demo_snapshot", act: "phux_demo_act" },
} as const;

export const programs = [
  "orbit",
  "registry",
  "fern",
  "sin(x + t) * cos(2*x - t)",
];
