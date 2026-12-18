export const PLAYGROUND = {
  path: "/#live-workspace",
  manifest: "/playground.json",
  description: "Split a local PHUX session and run independent JavaScript waveforms. Each pane plots f(x,t) over time.",
  actions: ["split", "next", "zoom", "close", "pause", "reset", "detach", "attach"],
  tools: { snapshot: "phux_demo_snapshot", act: "phux_demo_act" },
} as const;

export const waves = [
  "sin(x + t) * cos(2*x - t)",
  "cos(x*x - t) / (1 + x*x/6)",
  "sin(3*x + t) * sin(x - t)",
  "cos(x + sin(t)) ** 5",
];
