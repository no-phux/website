export const PLAYGROUND = {
  path: "/classic#live-workspace",
  manifest: "/playground.json",
  description: "One browser-local PHUX session across browser, desktop, phone and terminal. Split right or down, drag panes, or swipe between phone panes.",
  actions: ["split", "below", "swap", "next", "zoom", "close", "pause", "reset", "detach", "attach"],
  tools: { snapshot: "phux_demo_snapshot", act: "phux_demo_act" },
} as const;

export const programs = [
  "orbit",
  "registry",
  "fern",
  "sin(x + t) * cos(2*x - t)",
];
