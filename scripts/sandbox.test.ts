import { expect, test } from "bun:test";
import { createSandbox } from "../src/lib/sandbox";

test("guests receive data but no ambient authority or persistent bindings", async () => {
  const vm = createSandbox();
  try {
    expect(await vm.execute("const secret = input.x; return secret * 2", { x: 21 })).toEqual({ ok: true, value: 42 });
    expect(await vm.execute("return [typeof secret,typeof fetch,typeof window,typeof process,typeof postMessage]"))
      .toEqual({ ok: true, value: Array(5).fill("undefined") });
    expect(await vm.execute("return Array(9000).fill(42)")).toMatchObject({ ok: false, kind: "limit" });
    expect(await vm.execute("while(true){}")).toMatchObject({ ok: false, kind: "timeout" });
    expect(await vm.execute("return 2+3")).toEqual({ ok: true, value: 5 });
  } finally { vm.dispose(); }
});

test("busy, aborted and disposed executions settle independently", async () => {
  const vm = createSandbox();
  const abort = new AbortController();
  const running = vm.execute("while(true){}", null, abort.signal);
  expect(await vm.execute("return 1")).toMatchObject({ kind: "busy" });
  abort.abort();
  expect(await running).toMatchObject({ kind: "cancelled" });
  const last = vm.execute("return 1");
  vm.dispose();
  expect(await last).toMatchObject({ kind: "cancelled" });
});
