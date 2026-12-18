import { createSandbox } from "../../lib/sandbox";

const depth = 42;

// Each ridge is one result, newest at the front. The opaque fill hides the
// parts of older samples occluded by a nearer peak.
export function paint(canvas: HTMLCanvasElement, rows: number[][], color: number) {
  const ctx = canvas.getContext("2d")!;
  const scale = Math.min(devicePixelRatio, 2);
  const w = Math.round(canvas.clientWidth * scale);
  const h = Math.round(canvas.clientHeight * scale);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = scale;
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

  function stop() {
    sandbox.dispose();
    busy = false;
  }

  function fail(message: string) {
    stop();
    state.error = message;
    refresh();
  }

  async function step(paused: boolean) {
    if (busy || state.error || (paused && rows.length >= depth)) return;
    busy = true;
    const result = await sandbox.execute(`
      const {sin, cos, tan, exp, abs, sqrt, PI, max, min} = Math;
      const t = input;
      return Array.from({length: 121}, (_, i) => {
        const x = (i - 60) / 12;
        return (${state.code});
      })`, state.tick / 12);
    if (!result.ok) {
      if (result.kind !== "cancelled") fail(result.message);
      return;
    }
    busy = false;
    const row = result.value;
    if (!Array.isArray(row) || row.length !== 121 || !row.every(Number.isFinite)) {
      return fail("Return a finite number for every x from −5 to 5.");
    }
    state.tick++;
    rows.push(row);
    if (rows.length > depth) rows.shift();
    if (rows.length < depth) return void step(true);
    paint(canvas, rows, color);
  }

  return {
    state, step, stop,
    redraw: () => paint(canvas, rows, color),
    run(code: string) {
      stop();
      rows = [];
      Object.assign(state, { code, tick: 0, error: "" });
      step(true);
    },
  };
}
