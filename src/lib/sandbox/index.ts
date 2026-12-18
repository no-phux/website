import type { Json } from "psychoscript";

export type SandboxResult =
  | { ok: true; value: Json }
  | { ok: false; kind: "guest" | "timeout" | "cancelled" | "unavailable" | "limit" | "busy"; message: string };

export type SandboxRequest = { source: string; input: Json };

/** One execution at a time. The worker stays warm; guest state never carries over.
 * Pass data as `input`, never interpolate it into source. Validate returned JSON
 * before using it. No host capabilities are exposed to guest programs.
 */
export function createSandbox() {
  let worker: Worker | undefined;
  let cancel: (() => void) | undefined;

  function terminate() {
    worker?.terminate();
    worker = undefined;
  }

  function dispose() {
    cancel?.();
    terminate();
  }

  async function execute(source: string, input: Json = null, signal?: AbortSignal): Promise<SandboxResult> {
    if (cancel) return { ok: false, kind: "busy", message: "An execution is already running." };
    if (signal?.aborted) return { ok: false, kind: "cancelled", message: "Execution cancelled." };
    if (source.length > 8192 || JSON.stringify(input).length > 65536) {
      return { ok: false, kind: "limit", message: "Program or input exceeds the sandbox limit." };
    }
    const cold = !worker;
    return new Promise(resolve => {
      const finish = (result: SandboxResult) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        cancel = undefined;
        if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (!result.ok) terminate();
        resolve(result);
      };
      const abort = () => finish({ ok: false, kind: "cancelled", message: "Execution cancelled." });
      const unavailable = () => finish({ ok: false, kind: "unavailable", message: "Could not start the JavaScript sandbox." });
      // A native operation can outlast the interpreter's cooperative time limit.
      const timer = setTimeout(() => finish({ ok: false, kind: "timeout", message: "Execution timed out." }), cold ? 12000 : 1000);
      cancel = abort;
      signal?.addEventListener("abort", abort, { once: true });
      try {
        worker ??= new Worker(new URL("./runtime.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }: MessageEvent<SandboxResult>) => finish(data);
        worker.onerror = worker.onmessageerror = unavailable;
        worker.postMessage({ source, input } satisfies SandboxRequest);
      } catch {
        unavailable();
      }
    });
  }
  return { execute, dispose };
}
