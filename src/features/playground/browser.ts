import { statusWord } from "../../lib/vocabulary";
import { siteModelContext } from "../../webmcp";
import {
  demoSnapshot,
  execCommand,
  initialState,
  isDemoAction,
  isDemoFinish,
  paneStateText,
  PLAYGROUND,
  setFinish,
  step,
  type DemoState,
  type PaneName,
  type TerminalLine,
} from "./scenario";

function renderLines(target: HTMLElement, lines: readonly TerminalLine[]) {
  const fragment = document.createDocumentFragment();
  for (const line of lines) {
    const row = document.createElement("span");
    row.className = `t-line t-${line.kind}`;
    row.textContent = line.text;
    fragment.append(row);
  }
  target.replaceChildren(fragment);
}

export function mountPlayground(root: HTMLElement) {
  const stage = root.closest<HTMLElement>("[data-finish]") ?? root;
  const logsTemplate = root.querySelector<HTMLTemplateElement>("[data-demo-logs-template]")!;
  logsTemplate.after(logsTemplate.content.cloneNode(true));

  const humanOut = root.querySelector<HTMLElement>("[data-demo-human-output]")!;
  const agentOut = root.querySelector<HTMLElement>("[data-demo-output]")!;
  const agentStatus = root.querySelector<HTMLElement>("[data-demo-agent-status]")!;
  const statusBar = root.querySelector<HTMLElement>("[data-demo-status]")!;
  const paneCount = root.querySelector<HTMLElement>("[data-demo-count]")!;
  const paneJson = root.querySelector<HTMLElement>("[data-demo-json]")!;
  const jsonDrawer = root.querySelector<HTMLElement>("[data-demo-json-drawer]")!;
  const jsonToggle = root.querySelector<HTMLButtonElement>("[data-demo-action=inspect-json]")!;
  const logsPane = root.querySelector<HTMLElement>("[data-demo-pane=logs]")!;
  const logsTab = root.querySelector<HTMLButtonElement>("[data-demo-tab=logs]")!;
  const splitBtn = root.querySelector<HTMLButtonElement>("[data-demo-action=split]")!;
  const form = root.querySelector<HTMLFormElement>("[data-demo-form]")!;
  const input = root.querySelector<HTMLInputElement>("[data-demo-input]")!;
  const tabs = root.querySelectorAll<HTMLButtonElement>("[data-demo-tab]");
  const panes = root.querySelectorAll<HTMLElement>("[data-demo-pane]");
  const finishes = root.querySelectorAll<HTMLButtonElement>("[data-demo-finish]");

  let state: DemoState = initialState;
  const history: string[] = [];
  let historyIndex = -1;
  let prefixPending = false;
  let prefixTimer: ReturnType<typeof setTimeout> | undefined;

  const snapshot = () => demoSnapshot(state);

  function render() {
    const current = snapshot();
    const agent = current.panes[1]!;
    stage.dataset.finish = state.finish;
    renderLines(humanOut, state.humanLines);
    renderLines(agentOut, state.agentLines);
    agentStatus.textContent = statusWord(agent.status);
    agentStatus.dataset.demoAgentStatus = agent.status;
    paneJson.textContent = paneStateText(current);
    statusBar.textContent = current.event;
    paneCount.textContent = `${current.panes.length} panes`;
    logsPane.hidden = !state.split;
    logsTab.hidden = !state.split;
    root.dataset.demoSplit = String(state.split);
    splitBtn.textContent = state.split ? "Close @3" : "Split";
    splitBtn.dataset.demoAction = state.split ? "close-logs" : "split";
    splitBtn.setAttribute("aria-label", state.split ? "Close split pane" : "Split pane");
    jsonDrawer.hidden = !state.jsonOpen;
    jsonToggle.setAttribute("aria-expanded", String(state.jsonOpen));
    for (const tab of tabs) {
      tab.setAttribute("aria-pressed", String(tab.dataset.demoTab === state.focused));
    }
    for (const pane of panes) {
      pane.toggleAttribute("data-demo-selected", pane.dataset.demoPane === state.focused);
    }
    for (const swatch of finishes) {
      swatch.setAttribute("aria-pressed", String(swatch.dataset.demoFinish === state.finish));
    }
  }

  function act(action: unknown) {
    if (!isDemoAction(action)) return { accepted: false, snapshot: snapshot() };
    const next = step(state, action);
    if (next === state && action !== "reset") return { accepted: false, snapshot: snapshot() };
    state = next;
    render();
    return { accepted: true, snapshot: snapshot() };
  }

  function exec(command: unknown) {
    const result = execCommand(state, command);
    state = result.state;
    if (typeof command === "string" && command.trim()) {
      history.push(command.trim());
      historyIndex = history.length;
    }
    render();
    return { accepted: result.accepted, snapshot: snapshot() };
  }

  function cycleFocus() {
    const order: PaneName[] = state.split ? ["human", "agent", "logs"] : ["human", "agent"];
    const next = order[(order.indexOf(state.focused) + 1) % order.length]!;
    const map: Record<PaneName, string> = { human: "focus-human", agent: "focus-agent", logs: "focus-logs" };
    act(map[next]);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value.trim();
    input.value = "";
    if (!value) return;
    exec(value);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowUp" && history.length > 0) {
      event.preventDefault();
      historyIndex = Math.max(0, historyIndex - 1);
      input.value = history[historyIndex] ?? "";
    } else if (event.key === "ArrowDown" && history.length > 0) {
      event.preventDefault();
      historyIndex = Math.min(history.length, historyIndex + 1);
      input.value = history[historyIndex] ?? "";
    } else if (event.key === "Tab" && input.value.trim()) {
      const prefix = input.value.trim().toLowerCase();
      const match = PLAYGROUND.commands.find((cmd) => cmd.toLowerCase().startsWith(prefix));
      if (match) {
        event.preventDefault();
        input.value = match;
      }
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      prefixPending = true;
      clearTimeout(prefixTimer);
      prefixTimer = setTimeout(() => { prefixPending = false; }, 1200);
      return;
    }
    if (!prefixPending) return;
    prefixPending = false;
    clearTimeout(prefixTimer);
    if (event.key === "%") {
      event.preventDefault();
      act("split");
    } else if (event.key.toLowerCase() === "x") {
      event.preventDefault();
      act("close-logs");
    } else if (event.key.toLowerCase() === "o") {
      event.preventDefault();
      cycleFocus();
    }
  });

  root.addEventListener("click", (event) => {
    const target = event.target as Element;
    const finishBtn = target.closest("button[data-demo-finish]");
    if (finishBtn instanceof HTMLButtonElement && isDemoFinish(finishBtn.dataset.demoFinish)) {
      state = setFinish(state, finishBtn.dataset.demoFinish);
      render();
      return;
    }
    const cmdBtn = target.closest("button[data-demo-cmd]");
    if (cmdBtn instanceof HTMLButtonElement && cmdBtn.dataset.demoCmd) {
      exec(cmdBtn.dataset.demoCmd);
      return;
    }
    const actionBtn = target.closest("button[data-demo-action]");
    if (actionBtn instanceof HTMLButtonElement) {
      act(actionBtn.dataset.demoAction);
      return;
    }
    const paneEl = target.closest<HTMLElement>("[data-demo-pane]");
    if (paneEl?.dataset.demoPane) {
      const name = paneEl.dataset.demoPane as PaneName;
      if (name === "human") {
        act("focus-human");
        if (!window.getSelection()?.toString()) input.focus({ preventScroll: true });
      } else if (name === "agent") {
        act("focus-agent");
      } else if (name === "logs") {
        act("focus-logs");
      }
    }
  });

  root.dataset.demoReady = "";
  render();
  return { snapshot, exec, act };
}

export function registerPlaygroundTools(demo: ReturnType<typeof mountPlayground>) {
  const context = siteModelContext(globalThis);
  if (!context) return;
  void (async () => {
    await context.registerTool({
      name: PLAYGROUND.tools.snapshot,
      description: "Read the focused pane, status, and transcripts in the phux hero workspace.",
      inputSchema: { type: "object", properties: {} },
      execute: async () => demo.snapshot(),
      annotations: { readOnlyHint: true },
    });
    await context.registerTool({
      name: PLAYGROUND.tools.exec,
      description: "Execute a supported phux command (such as 'phux run @2 cargo test' or 'phux ls --json') in the browser-local hero workspace.",
      inputSchema: {
        type: "object",
        properties: { command: { type: "string", description: "Command to execute, e.g. 'phux run @2 cargo test' or 'phux split'." } },
        required: ["command"],
      },
      execute: async (input) => demo.exec(input?.command),
      annotations: { readOnlyHint: false },
    });
    await context.registerTool({
      name: PLAYGROUND.tools.act,
      description: "Run a named action (run-tests, split, close-logs, focus-human, focus-agent, inspect-json, snapshot-agent, reset) in the browser-local hero workspace.",
      inputSchema: {
        type: "object",
        properties: { action: { type: "string", enum: PLAYGROUND.actions } },
        required: ["action"],
      },
      execute: async (input) => demo.act(input?.action),
      annotations: { readOnlyHint: false },
    });
  })().catch(() => { /* Optional WebMCP registration; the workspace stays interactive. */ });
}
