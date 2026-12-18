import { createSandbox } from "../../lib/sandbox";
import { drawSurface } from "./surfaces";

const depth = 42;

// Each ridge is one result, newest at the front. The opaque fill hides the
// parts of older samples occluded by a nearer peak.
function paint(canvas: HTMLCanvasElement, rows: number[][], color: number, terminal: boolean) {
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (terminal) {
    ctx.fillStyle = "rgb(149 255 177)";
    ctx.font = `${14 * Math.min(devicePixelRatio, 2)}px monospace`;
    rows.at(-1)!.forEach((value, i) => ctx.fillText("✦", i*w/121, h*(.5-.37*Math.tanh(value))));
    return;
  }
  ctx.lineWidth = Math.min(devicePixelRatio, 2);
  for (const [index, row] of rows.entries()) {
    const z = (index + depth - rows.length) / depth;
    const span = w * (0.65 + z * 0.46);
    ctx.beginPath();
    row.forEach((value, i) => {
      const x = i / (row.length - 1);
      const amplitude = Math.sin(Math.PI * x) ** 1.5;
      const y = 0.29 + 0.48 * z - amplitude * Math.tanh(value) * 0.32;
      ctx.lineTo((w - span) / 2 + span * x, y * h);
    });
    ctx.fillStyle = `hsl(${color} 30% 7%)`;
    ctx.strokeStyle = `hsl(${color - 32 * z} 96% ${48 + 32 * z}% / ${0.28 + 0.72 * z})`;
    ctx.stroke();
    ctx.lineTo((w + span) / 2, h);
    ctx.lineTo((w - span) / 2, h);
    ctx.fill();
  }
}

export function program(canvas: HTMLCanvasElement, color: number, initial: string, refresh: () => void) {
  const sandbox = createSandbox();
  let busy = false;
  let rows: number[][] = [];
  const state = { code: initial, tick: 0, error: "" };
  const buffer = document.createElement("canvas");
  const monitor = () => state.code === "registry";
  const visual = () => state.code === "orbit" || state.code === "fern";
  function redraw() {
    if (!canvas.clientWidth || !canvas.clientHeight || monitor() || !rows.length) return;
    const scale = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const terminal = !!canvas.closest('[data-view="terminal"]');
    if (visual()) drawSurface(canvas, buffer, state.code, rows.at(-1)!, terminal);
    else paint(canvas, rows, color, terminal);
  }

  function stop() {
    sandbox.dispose();
    busy = false;
  }

  function fail(message: string) {
    stop();
    state.error = message;
    refresh();
  }

  function source() {
    if (state.code === "orbit") return `return Array.from({length:121}, (_,i) => 5*Math.sqrt(i/121) + input*18/(50+i))`;
    if (state.code === "fern") return `return Array.from({length:121}, (_,i) => Math.sin(input + i/30))`;
    return `
      const {sin, cos, tan, exp, abs, sqrt, PI, max, min} = Math;
      const t = input;
      return Array.from({length: 121}, (_, i) => {
        const x = (i - 60) / 12;
        return (${state.code});
      })`;
  }

  async function step(paused: boolean) {
    if (busy || state.error) return;
    const history = visual() ? 1 : depth;
    if (paused && state.tick >= history) return;
    if (monitor()) { state.tick++; return; }
    await sample(history);
  }

  async function sample(history: number) {
    busy = true;
    const result = await sandbox.execute(source(), state.tick / 12);
    if (!result.ok) {
      if (result.kind !== "cancelled") fail(result.message);
      return;
    }
    busy = false;
    const row = result.value;
    if (!validRow(row)) {
      return fail("Return a finite number for every x from −5 to 5.");
    }
    state.tick++;
    rows.push(row);
    if (rows.length > history) rows.shift();
    if (rows.length < history) return void step(true);
    redraw();
  }

  return {
    state, step, stop, redraw, monitor,
    run(code: string) {
      stop();
      rows = [];
      Object.assign(state, { code, tick: 0, error: "" });
      step(true);
    },
  };
}

function validRow(row: unknown): row is number[] {
  return Array.isArray(row) && row.length === 121 && row.every(Number.isFinite);
}
