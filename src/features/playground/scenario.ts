export const PLAYGROUND = {
  path: "/try",
  manifest: "/try/manifest.json",
  description: "Run a job in the agent’s pane. Keep your own pane focused.",
  note: "Runs in this tab. Commands and agent output are simulated.",
  actions: ["run-tests", "focus-human", "focus-agent", "focus-scratch", "split", "close-scratch", "reset"],
  tools: { snapshot: "phux_demo_snapshot", act: "phux_demo_act" },
} as const;

export type DemoAction = typeof PLAYGROUND.actions[number];
export type PaneName = "human" | "agent" | "scratch";
export type DemoState = { focused: PaneName; split: boolean; testRuns: number };
export const initialState: DemoState = { focused: "human", split: false, testRuns: 0 };
export const initialMessage = "Send the sample test job to pane 02.";

const focus = (state: DemoState, focused: PaneName): DemoState =>
  state.focused === focused ? state : { ...state, focused };

const actions = {
  "run-tests": (state) => ({ ...state, testRuns: state.testRuns + 1 }),
  "focus-human": (state) => focus(state, "human"),
  "focus-agent": (state) => focus(state, "agent"),
  "focus-scratch": (state) => state.split ? focus(state, "scratch") : state,
  split: (state) => state.split ? state : { ...state, split: true, focused: "scratch" },
  "close-scratch": (state) => state.split ? { ...focus(state, state.focused === "scratch" ? "human" : state.focused), split: false } : state,
  reset: () => initialState,
} satisfies Record<DemoAction, (state: DemoState) => DemoState>;

export function isDemoAction(action: unknown): action is DemoAction {
  return typeof action === "string" && Object.hasOwn(actions, action);
}

export function step(state: DemoState, action: DemoAction): DemoState {
  return actions[action](state);
}

export function demoSnapshot({ focused, split, testRuns }: DemoState) {
  const human = { pane: "01", name: "human", status: "idle", transcript: "$ git status --short\n M src/cache.ts" } as const;
  const agent = {
    pane: "02", name: "agent",
    status: testRuns ? "done" : "idle",
    transcript: testRuns ? `> npm test\n✓ 18 tests passed · run ${testRuns}` : "Ready for a job.",
  } as const;
  const scratch = { pane: "03", name: "scratch", status: "idle", transcript: "New pane in this workspace." } as const;
  const panes = split ? [human, agent, scratch] : [human, agent];
  return { focused, panes: panes.map(pane => ({ ...pane, focused: focused === pane.name })) };
}

export function paneStateText({ panes }: ReturnType<typeof demoSnapshot>) {
  const rows = panes.map(({ pane, name, status, focused }) => JSON.stringify({ pane, name, status, focused }));
  return `[\n  ${rows.join(",\n  ")}\n]`;
}
