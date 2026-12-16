/**
 * Synchronous state for the browser-local multiplexer demo. The Effect UI
 * island renders this state; the runtime engine forwards DOM events and
 * external callers (window.phuxDemo, WebMCP) here, so every interaction sees
 * the same immediate answer.
 */
import {
  demoSnapshot,
  execCommand,
  initialState,
  isDemoAction,
  setFinish as applyFinish,
  step,
  type DemoFinish,
  type DemoState,
} from "./scenario";

export type PlaygroundSnapshot = ReturnType<typeof demoSnapshot>;
export type PlaygroundResult = { readonly accepted: boolean; readonly snapshot: PlaygroundSnapshot };

export type PlaygroundController = {
  readonly snapshot: () => PlaygroundSnapshot;
  readonly exec: (command: unknown) => PlaygroundResult;
  readonly act: (action: unknown) => PlaygroundResult;
};

export type DemoStore = {
  readonly getState: () => DemoState;
  readonly snapshot: () => PlaygroundSnapshot;
  readonly subscribe: (listener: (state: DemoState) => void) => () => void;
  readonly act: (action: unknown) => PlaygroundResult;
  readonly exec: (command: unknown) => PlaygroundResult;
  readonly setFinish: (finish: DemoFinish) => void;
};

export function createDemoStore(initial: DemoState = initialState): DemoStore {
  let state = initial;
  const listeners = new Set<(state: DemoState) => void>();

  const notify = () => {
    for (const listener of listeners) listener(state);
  };

  const setState = (next: DemoState) => {
    if (next === state) return;
    state = next;
    notify();
  };

  const snapshot = () => demoSnapshot(state);

  return {
    getState: () => state,
    snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    act: (action) => {
      if (!isDemoAction(action)) return { accepted: false, snapshot: snapshot() };
      const next = step(state, action);
      if (next === state && action !== "reset") return { accepted: false, snapshot: snapshot() };
      setState(next);
      return { accepted: true, snapshot: snapshot() };
    },
    exec: (command) => {
      const result = execCommand(state, command);
      setState(result.state);
      return { accepted: result.accepted, snapshot: snapshot() };
    },
    setFinish: (finish) => setState(applyFinish(state, finish)),
  };
}
