/**
 * The browser surround for the Effect UI playground island: one engine mount
 * binds DOM events to the synchronous demo store, exposes window.phuxDemo for
 * the acceptance checks, registers the WebMCP tools, and streams state changes
 * back into the Effect UI model.
 */
import { engineMount } from "../../ui/engine";
import { siteModelContext } from "../../webmcp";
import {
  isDemoFinish,
  PLAYGROUND,
  type DemoState,
  type PaneName,
} from "./scenario";
import { createDemoStore, type PlaygroundController } from "./store";

const focusActions: Record<PaneName, "focus-human" | "focus-agent" | "focus-logs"> = {
  human: "focus-human",
  agent: "focus-agent",
  logs: "focus-logs",
};

export const PlaygroundRuntime = engineMount(
  "PlaygroundRuntime",
  { args: {} },
  {
    acquire: (node: HTMLDivElement, _args, emit: (state: DemoState) => void) => {
      const store = createDemoStore();
      const input = node.querySelector<HTMLInputElement>("[data-demo-input]");
      const history: string[] = [];
      let historyIndex = -1;
      let prefixPending = false;
      let prefixTimer: ReturnType<typeof setTimeout> | undefined;

      const remember = (command: string) => {
        const trimmed = command.trim();
        if (!trimmed) return;
        history.push(trimmed);
        historyIndex = history.length;
      };

      const run = (command: string) => {
        remember(command);
        return store.exec(command);
      };

      const cycleFocus = () => {
        const state = store.getState();
        const order: PaneName[] = state.split ? ["human", "agent", "logs"] : ["human", "agent"];
        const next = order[(order.indexOf(state.focused) + 1) % order.length]!;
        store.act(focusActions[next]);
      };

      const unsubscribe = store.subscribe((state) => {
        // Keep the stage's finish hook immediate for callers reading the DOM
        // right after a press; the Effect UI model catches up with the rest.
        node.dataset.finish = state.finish;
        emit(state);
      });

      const controller: PlaygroundController = {
        snapshot: () => store.snapshot(),
        exec: (command) => {
          if (typeof command === "string") remember(command);
          return store.exec(command);
        },
        act: (action) => store.act(action),
      };

      Object.defineProperty(window, "phuxDemo", { value: controller, configurable: true });
      registerPlaygroundTools(controller);

      const onClick = (event: MouseEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        const finishButton = target.closest<HTMLButtonElement>("button[data-demo-finish]");
        if (finishButton) {
          if (isDemoFinish(finishButton.dataset.demoFinish)) store.setFinish(finishButton.dataset.demoFinish);
          return;
        }
        const commandButton = target.closest<HTMLButtonElement>("button[data-demo-cmd]");
        if (commandButton?.dataset.demoCmd) {
          run(commandButton.dataset.demoCmd);
          return;
        }
        const actionButton = target.closest<HTMLButtonElement>("button[data-demo-action]");
        if (actionButton?.dataset.demoAction) {
          const action = actionButton.dataset.demoAction;
          store.act(action);
          if (action === "reset") {
            if (input) input.value = "";
            historyIndex = history.length;
          }
          return;
        }
        const pane = target.closest<HTMLElement>("[data-demo-pane]");
        if (pane?.dataset.demoPane) {
          const name = pane.dataset.demoPane as PaneName;
          store.act(focusActions[name]);
          if (name === "human" && !window.getSelection()?.toString()) input?.focus({ preventScroll: true });
        }
      };

      const onSubmit = (event: SubmitEvent) => {
        const form = event.target instanceof HTMLFormElement ? event.target : null;
        if (!form?.matches("[data-demo-form]")) return;
        event.preventDefault();
        const field = form.querySelector<HTMLInputElement>("[data-demo-input]");
        if (!field) return;
        const value = field.value.trim();
        field.value = "";
        if (value) run(value);
      };

      const onKeyDown = (event: KeyboardEvent) => {
        const field = event.target;
        if (field instanceof HTMLInputElement && field.matches("[data-demo-input]")) {
          if (event.key === "ArrowUp" && history.length > 0) {
            event.preventDefault();
            historyIndex = Math.max(0, historyIndex - 1);
            field.value = history[historyIndex] ?? "";
          } else if (event.key === "ArrowDown" && history.length > 0) {
            event.preventDefault();
            historyIndex = Math.min(history.length, historyIndex + 1);
            field.value = history[historyIndex] ?? "";
          } else if (event.key === "Tab" && field.value.trim()) {
            const prefix = field.value.trim().toLowerCase();
            const match = PLAYGROUND.commands.find((command) => command.toLowerCase().startsWith(prefix));
            if (match) {
              event.preventDefault();
              field.value = match;
            }
          }
        }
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
          store.act("split");
        } else if (event.key.toLowerCase() === "x") {
          event.preventDefault();
          store.act("close-logs");
        } else if (event.key.toLowerCase() === "o") {
          event.preventDefault();
          cycleFocus();
        }
      };

      node.addEventListener("click", onClick);
      node.addEventListener("submit", onSubmit);
      node.addEventListener("keydown", onKeyDown);

      return {
        release: () => {
          clearTimeout(prefixTimer);
          node.removeEventListener("click", onClick);
          node.removeEventListener("submit", onSubmit);
          node.removeEventListener("keydown", onKeyDown);
          unsubscribe();
          if ((window as { phuxDemo?: unknown }).phuxDemo === controller) {
            Reflect.deleteProperty(window, "phuxDemo");
          }
        },
      };
    },
    release: (runtime) => runtime.release(),
  },
);

export function registerPlaygroundTools(demo: PlaygroundController) {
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
