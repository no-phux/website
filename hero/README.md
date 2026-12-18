# Browser PHUX session

`bash scripts/build-hero.sh` rebuilds the checked-in `src/features/playground/phux.wasm`
from the locked PHUX revision using Rust with `wasm32-unknown-unknown`,
cargo-gc and Binaryen `wasm-opt`. Astro ships the module as a hashed asset.

One instance owns one `phux-core` registry and one `phux-client-core` split tree.
The browser hosts up to four processes. Their pane numbers are local to this
instance and can be reused after closing. `kernel.ts` copies the layout records
and divider targets before the next WASM mutation. The module imports only
clock and entropy. It has no PTY, native daemon, persistent storage or network.
Detaching hides the view; the session ends when the island is disposed.

`relocate` applies PHUX `LayoutMutation::Move` and `Swap` to the client tree.
The registry pane displays a short fingerprint of each resource key alongside
the browser program and its sample counter. The desktop, phone and CRT views are
presentations of these same resources. No remote host is contacted.
The terminal accepts a local subset of PHUX commands: `phux ls`,
`phux swap-pane @1 @2`, and `phux mv --split horizontal @1 @2` (or
`vertical`). These read the registry or edit the layout without invoking a shell.

`src/lib/sandbox` is independent of PHUX and Effect UI. Each `createSandbox()`
has one worker, one in-flight execution and no guest host functions:

```ts
const vm = createSandbox();
try {
  const result = await vm.execute("return input.x * 2", { x: 21 }, signal);
  if (result.ok && typeof result.value === "number") console.log(result.value);
} finally {
  vm.dispose();
}
```

Use JSON input, validate returned data, and keep credentials out of the guest.
Psychoscript bounds execution time and output. The parent can terminate a
stalled worker. Workers do not impose a hard memory quota. Only the local editor
accepts programs; the manifest and WebMCP expose a fixed set of pane actions.

Run `bun test scripts/sandbox.test.ts` and `bun run verify:home` after building
the site to exercise cancellation, guest isolation and browser interactions.
