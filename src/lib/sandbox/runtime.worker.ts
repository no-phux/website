import { Runtime, type Json } from "psychoscript";
import type { SandboxRequest, SandboxResult } from "./index";

let input: Json = null;
const runtime = Runtime.make({
  limits: { timeoutMs: 120, maxOutputBytes: 8192 },
  globals: () => ({ input }),
});

async function run(source: string): Promise<SandboxResult> {
  const result = await runtime.execute(source);
  if (!result.ok) return {
    ok: false,
    kind: result.error.kind === "TimeoutExceeded" ? "timeout" : "guest",
    message: result.error.message.slice(0, 256),
  };
  if (result.truncated) return { ok: false, kind: "limit", message: "Output exceeds the sandbox limit." };
  return { ok: true, value: result.value };
}

self.onmessage = async ({ data }: MessageEvent<SandboxRequest>) => {
  input = data.input;
  try {
    self.postMessage(await run(data.source));
  } catch {
    self.postMessage({ ok: false, kind: "guest", message: "Execution failed." } satisfies SandboxResult);
  } finally {
    input = null;
  }
};
