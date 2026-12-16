import { Schema } from "effect";

export const PLAYGROUND = {
  path: "/#live-workspace",
  manifest: "/playground.json",
  description: "Drive an agent pane from your shell while your own pane stays focused.",
  note: "Runs locally in your browser · simulated panes · zero network calls.",
  finishes: ["arena", "graphite", "silt", "stardust"],
  actions: [
    "run-tests",
    "focus-human",
    "focus-agent",
    "focus-logs",
    "split",
    "close-logs",
    "inspect-json",
    "snapshot-agent",
    "reset",
  ],
  commands: [
    "phux run @2 cargo test",
    "phux ls --json",
    "phux snapshot @2",
    "phux split",
    "phux kill @3",
    "phux focus @2",
    "clear",
    "help",
  ],
  tools: {
    snapshot: "phux_demo_snapshot",
    exec: "phux_demo_exec",
    act: "phux_demo_act",
  },
} as const;

export type DemoFinish = (typeof PLAYGROUND.finishes)[number];
export type DemoAction = (typeof PLAYGROUND.actions)[number];
export type PaneName = "human" | "agent" | "logs";

export const TerminalLineSchema = Schema.Struct({
  kind: Schema.Literals(["cmd", "ok", "dim", "accent", "plain"]),
  text: Schema.String,
});
export type TerminalLine = typeof TerminalLineSchema.Type;

export const DemoStateSchema = Schema.Struct({
  focused: Schema.Literals(["human", "agent", "logs"]),
  split: Schema.Boolean,
  testRuns: Schema.Number,
  jsonOpen: Schema.Boolean,
  finish: Schema.Literals(["arena", "graphite", "silt", "stardust"]),
  humanLines: Schema.Array(TerminalLineSchema),
  agentLines: Schema.Array(TerminalLineSchema),
  lastEvent: Schema.String,
});
export type DemoState = typeof DemoStateSchema.Type;

export const INITIAL_HUMAN_LINES: readonly TerminalLine[] = [
  { kind: "cmd", text: "$ git status --short" },
  { kind: "plain", text: " M crates/phux-server/src/cache.rs" },
  { kind: "plain", text: " M crates/phux-server/src/commands/run.rs" },
  { kind: "cmd", text: "$ git diff --stat" },
  { kind: "dim", text: " 2 files changed, 32 insertions(+), 7 deletions(-)" },
  { kind: "dim", text: " session/dev · @1 focused · @2 claude idle" },
];

export const INITIAL_AGENT_LINES: readonly TerminalLine[] = [
  { kind: "accent", text: "claude · ~/api" },
  { kind: "plain", text: "● Read   crates/phux-server/src/cache.rs" },
  { kind: "dim", text: "  Read 214 lines" },
  { kind: "plain", text: "● Edit   crates/phux-server/src/cache.rs" },
  { kind: "dim", text: "  +18 −3" },
  { kind: "plain", text: "Ready for phux run @2 <cmd>" },
];

export const LOGS_LINES: readonly TerminalLine[] = [
  { kind: "accent", text: "phuxd · protocol 0.9" },
  { kind: "plain", text: "uds  ~/.local/state/phux/default.sock" },
  { kind: "dim", text: "quic 127.0.0.1:4433 · 2 local views" },
];

export const initialState: DemoState = {
  focused: "human",
  split: false,
  testRuns: 0,
  jsonOpen: false,
  finish: "arena",
  humanLines: INITIAL_HUMAN_LINES,
  agentLines: INITIAL_AGENT_LINES,
  lastEvent: "Ready. Type a phux command or click a shortcut.",
};

const MAX_LINES = 10;
const appendLines = (lines: readonly TerminalLine[], next: readonly TerminalLine[]): readonly TerminalLine[] =>
  [...lines, ...next].slice(-MAX_LINES);

const setFocus = (state: DemoState, focused: PaneName, label: string): DemoState =>
  state.focused === focused ? state : { ...state, focused, lastEvent: `${label} focused.` };

function runJob(state: DemoState, job: string): DemoState {
  const nextRun = state.testRuns + 1;
  const cmd = job.trim() || "cargo test";
  const agentLines = appendLines(
    state.testRuns === 0 ? state.agentLines.slice(0, 1) : state.agentLines,
    [
      { kind: "cmd", text: `$ ${cmd}` },
      { kind: "dim", text: "   Compiling phux-server v0.178.0" },
      { kind: "ok", text: `✓ 42 passed · exit 0 · run ${nextRun}` },
    ],
  );
  const humanLines = appendLines(state.humanLines, [
    { kind: "cmd", text: `$ phux run @2 ${cmd}` },
    { kind: "ok", text: `@2 done · exit 0 (run ${nextRun})` },
  ]);
  return {
    ...state,
    testRuns: nextRun,
    humanLines,
    agentLines,
    lastEvent: `@2 finished ${cmd} (exit 0) while @1 stayed focused.`,
  };
}

function splitPane(state: DemoState, echo = false): DemoState {
  if (state.split) return state;
  const humanLines = echo
    ? appendLines(state.humanLines, [
        { kind: "cmd", text: "$ phux split" },
        { kind: "accent", text: "spawned @3 logs" },
      ])
    : state.humanLines;
  return { ...state, split: true, focused: "logs", humanLines, lastEvent: "Split pane @3 logs." };
}

function closeLogs(state: DemoState, echo = false): DemoState {
  if (!state.split) return state;
  const focused = state.focused === "logs" ? "human" : state.focused;
  const humanLines = echo
    ? appendLines(state.humanLines, [
        { kind: "cmd", text: "$ phux kill @3" },
        { kind: "dim", text: "closed @3 logs" },
      ])
    : state.humanLines;
  return { ...state, split: false, focused, humanLines, lastEvent: "Closed pane @3." };
}

function snapshotTarget(state: DemoState, target: PaneName): DemoState {
  const snap = demoSnapshot(state);
  const pane = snap.panes.find((item) => item.name === target);
  if (!pane) {
    return {
      ...state,
      humanLines: appendLines(state.humanLines, [
        { kind: "cmd", text: "$ phux snapshot @3" },
        { kind: "dim", text: "pane @3 is not open (run: phux split)" },
      ]),
      lastEvent: "Pane @3 is not open.",
    };
  }
  const tail = pane.lines.at(-1) ?? "";
  return {
    ...state,
    humanLines: appendLines(state.humanLines, [
      { kind: "cmd", text: `$ phux snapshot ${pane.id}` },
      { kind: "accent", text: `[${pane.id} ${pane.status}] ${tail}` },
    ]),
    lastEvent: `Captured snapshot of ${pane.id}.`,
  };
}

function listPanes(state: DemoState, asJson: boolean): DemoState {
  const snap = demoSnapshot(state);
  const summary = asJson
    ? JSON.stringify(snap.panes.map(({ id, name, status, focused }) => ({ id, name, status, focused })))
    : snap.panes.map(({ id, name, status, focused }) => `${id} ${name.padEnd(6)} ${status}${focused ? " *" : ""}`).join("  ·  ");
  return {
    ...state,
    jsonOpen: asJson ? true : state.jsonOpen,
    humanLines: appendLines(state.humanLines, [
      { kind: "cmd", text: asJson ? "$ phux ls --json" : "$ phux ls" },
      { kind: "accent", text: summary },
    ]),
    lastEvent: asJson ? "Printed live JSON pane list." : "Listed active panes.",
  };
}

const actions = {
  "run-tests": (state) => runJob(state, "cargo test"),
  "focus-human": (state) => setFocus(state, "human", "@1 shell"),
  "focus-agent": (state) => setFocus(state, "agent", "@2 agent"),
  "focus-logs": (state) => (state.split ? setFocus(state, "logs", "@3 logs") : state),
  split: (state) => splitPane(state, false),
  "close-logs": (state) => closeLogs(state, false),
  "inspect-json": (state) => ({
    ...state,
    jsonOpen: !state.jsonOpen,
    lastEvent: state.jsonOpen ? "Closed pane JSON." : "Opened live pane JSON.",
  }),
  "snapshot-agent": (state) => snapshotTarget(state, "agent"),
  reset: (state) => ({ ...initialState, finish: state.finish }),
} satisfies Record<DemoAction, (state: DemoState) => DemoState>;

export function isDemoAction(action: unknown): action is DemoAction {
  return typeof action === "string" && Object.hasOwn(actions, action);
}

export function isDemoFinish(finish: unknown): finish is DemoFinish {
  return typeof finish === "string" && (PLAYGROUND.finishes as readonly string[]).includes(finish);
}

export function step(state: DemoState, action: DemoAction): DemoState {
  return actions[action](state);
}

export function setFinish(state: DemoState, finish: DemoFinish): DemoState {
  return state.finish === finish ? state : { ...state, finish };
}

/** Parse and execute a real phux command locally inside the hero workspace. */
export function execCommand(state: DemoState, raw: unknown): { accepted: boolean; state: DemoState } {
  if (typeof raw !== "string") return { accepted: false, state };
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return { accepted: false, state };
  const lower = trimmed.toLowerCase();

  if (lower === "reset") return { accepted: true, state: step(state, "reset") };
  if (lower === "clear") {
    return {
      accepted: true,
      state: { ...state, humanLines: [], lastEvent: "Cleared @1 shell." },
    };
  }
  if (lower === "help" || lower === "phux --help" || lower === "phux help") {
    return {
      accepted: true,
      state: {
        ...state,
        humanLines: appendLines(state.humanLines, [
          { kind: "cmd", text: `$ ${trimmed}` },
          { kind: "plain", text: "phux run @2 <cmd>  ·  phux ls --json  ·  phux snapshot @2" },
          { kind: "dim", text: "phux split  ·  phux kill @3  ·  phux focus @1|@2  ·  clear" },
        ]),
        lastEvent: "Listed local phux commands.",
      },
    };
  }
  if (lower === "phux split" || lower === "split") {
    const next = splitPane(state, true);
    return { accepted: next !== state, state: next };
  }
  if (lower === "phux kill @3" || lower === "phux close" || lower === "close") {
    const next = closeLogs(state, true);
    return { accepted: next !== state, state: next };
  }
  if (lower === "phux ls --json" || lower === "ls --json") {
    return { accepted: true, state: listPanes(state, true) };
  }
  if (lower === "phux ls" || lower === "ls") {
    return { accepted: true, state: listPanes(state, false) };
  }
  if (lower === "phux snapshot" || lower === "phux snapshot @2" || lower === "snapshot @2") {
    return { accepted: true, state: snapshotTarget(state, "agent") };
  }
  if (lower === "phux snapshot @1") {
    return { accepted: true, state: snapshotTarget(state, "human") };
  }
  if (lower === "phux snapshot @3") {
    return { accepted: true, state: snapshotTarget(state, "logs") };
  }
  if (lower === "phux focus @1" || lower === "focus @1") {
    return { accepted: true, state: setFocus(state, "human", "@1 shell") };
  }
  if (lower === "phux focus @2" || lower === "focus @2") {
    return { accepted: true, state: setFocus(state, "agent", "@2 agent") };
  }
  if (lower === "phux focus @3" || lower === "focus @3") {
    const next = state.split ? setFocus(state, "logs", "@3 logs") : state;
    return { accepted: next !== state, state: next };
  }
  const runMatch = /^phux run @2(?:\s+(.+))?$/i.exec(trimmed);
  if (runMatch) {
    return { accepted: true, state: runJob(state, runMatch[1] ?? "cargo test") };
  }
  if (lower === "cargo test" || lower === "npm test" || lower === "bun test") {
    return { accepted: true, state: runJob(state, trimmed) };
  }

  return {
    accepted: false,
    state: {
      ...state,
      humanLines: appendLines(state.humanLines, [
        { kind: "cmd", text: `$ ${trimmed}` },
        { kind: "dim", text: "local hero demo — try: phux run @2 cargo test · phux ls --json · help" },
      ]),
      lastEvent: "Unknown command in local demo. Type help or open /embed for a real Linux shell.",
    },
  };
}

export function demoSnapshot(state: DemoState) {
  const human = {
    id: "@1",
    pane: "01",
    name: "human" as const,
    title: "shell",
    status: "idle" as const,
    lines: state.humanLines.map((line) => line.text),
    transcript: state.humanLines.map((line) => line.text).join("\n"),
  };
  const agent = {
    id: "@2",
    pane: "02",
    name: "agent" as const,
    title: "claude",
    status: (state.testRuns > 0 ? "done" : "idle") as "done" | "idle",
    lines: state.agentLines.map((line) => line.text),
    transcript: state.agentLines.map((line) => line.text).join("\n"),
  };
  const logs = {
    id: "@3",
    pane: "03",
    name: "logs" as const,
    title: "logs",
    status: "idle" as const,
    lines: LOGS_LINES.map((line) => line.text),
    transcript: LOGS_LINES.map((line) => line.text).join("\n"),
  };
  const panes = state.split ? [human, agent, logs] : [human, agent];
  return {
    session: "dev",
    focused: state.focused,
    finish: state.finish,
    jsonOpen: state.jsonOpen,
    event: state.lastEvent,
    panes: panes.map((pane) => ({ ...pane, focused: state.focused === pane.name })),
  };
}

export function paneStateText(snap: ReturnType<typeof demoSnapshot>): string {
  const rows = snap.panes.map(({ id, name, status, focused }) => JSON.stringify({ id, name, status, focused }));
  return `[\n  ${rows.join(",\n  ")}\n]`;
}
