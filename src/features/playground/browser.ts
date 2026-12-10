import { statusWord } from "../../lib/vocabulary";
import { siteModelContext } from "../../webmcp";
import { demoSnapshot, initialMessage, initialState, isDemoAction, paneStateText, PLAYGROUND, step, type DemoAction } from "./scenario";

const messages = {
  "run-tests": "Pane 02 finished the sample tests.",
  "focus-human": "Pane 01 focused.",
  "focus-agent": "Pane 02 focused.",
  "focus-scratch": "Pane 03 focused.",
  split: "Scratch pane added.",
  "close-scratch": "Scratch pane closed.",
  reset: initialMessage,
} satisfies Record<DemoAction, string>;

export function mountPlayground(root: HTMLElement) {
  const scratchTemplate = root.querySelector<HTMLTemplateElement>("[data-demo-scratch]")!;
  scratchTemplate.after(scratchTemplate.content.cloneNode(true));
  const status = root.querySelector<HTMLElement>("[data-demo-status]")!;
  const output = root.querySelector<HTMLElement>("[data-demo-output]")!;
  const agentStatus = root.querySelector<HTMLElement>("[data-demo-agent-status]")!;
  const paneJson = root.querySelector<HTMLElement>("[data-demo-json]")!;
  const scratch = root.querySelector<HTMLElement>("[data-demo-pane=scratch]")!;
  const scratchTab = root.querySelector<HTMLButtonElement>("[data-demo-tab=scratch]")!;
  const split = root.querySelector<HTMLButtonElement>("[data-demo-action=split]")!;
  const tabs = root.querySelectorAll<HTMLButtonElement>("[data-demo-tab]");
  const panes = root.querySelectorAll<HTMLElement>("[data-demo-pane]");
  let state = initialState;

  const snapshot = () => demoSnapshot(state);
  function act(action: unknown) {
    if (!isDemoAction(action)) return { accepted: false, snapshot: snapshot() };
    const next = step(state, action);
    if (next === state && action !== "reset") return { accepted: false, snapshot: snapshot() };
    state = next;
    const current = snapshot();
    const agent = current.panes[1]!;
    output.textContent = agent.transcript;
    agentStatus.textContent = statusWord(agent.status);
    agentStatus.dataset.demoAgentStatus = agent.status;
    paneJson.textContent = paneStateText(current);
    status.textContent = messages[action];
    scratch.hidden = !state.split;
    scratchTab.hidden = !state.split;
    split.textContent = state.split ? "Close scratch" : "Split pane";
    split.dataset.demoAction = state.split ? "close-scratch" : "split";
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.demoTab === state.focused));
    for (const pane of panes) pane.toggleAttribute("data-demo-selected", pane.dataset.demoPane === state.focused);
    return { accepted: true, snapshot: current };
  }

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button[data-demo-action]");
    if (button instanceof HTMLButtonElement) act(button.dataset.demoAction);
  });

  root.dataset.demoReady = "";
  return { snapshot, act };
}

export function registerPlaygroundTools(demo: ReturnType<typeof mountPlayground>) {
  const context = siteModelContext(globalThis);
  if (!context) return;
  void (async () => {
    await context.registerTool({
      name: PLAYGROUND.tools.snapshot,
      description: "Read the focused pane and the human and agent transcripts in the sample phux workspace.",
      inputSchema: { type: "object", properties: {} },
      execute: async () => demo.snapshot(),
      annotations: { readOnlyHint: true },
    });
    await context.registerTool({
      name: PLAYGROUND.tools.act,
      description: "Focus or split panes or send a sample test job in this tab. No real commands run.",
      inputSchema: {
        type: "object",
        properties: { action: { type: "string", enum: PLAYGROUND.actions } },
        required: ["action"],
      },
      execute: async (input) => demo.act(input?.action),
      annotations: { readOnlyHint: false },
    });
  })().catch(() => { /* Optional browser integration. The playground stays interactive. */ });
}
