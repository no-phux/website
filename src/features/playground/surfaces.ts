// The graphical and character displays consume the same samples. No second
// process or replay is started when the presentation changes.
type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, row: number[]) => void;

const orbit: Painter = (ctx, w, h, phases) => {
  const r = Math.min(w * .43, h * .56);
  ctx.translate(w / 2, h * .52);
  ctx.rotate(-.36);
  ctx.scale(1, .61);
  ctx.globalCompositeOperation = "lighter";
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, "rgb(255 185 105 / .75)");
  glow.addColorStop(.22, "rgb(235 81 32 / .23)");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(-r, -r, 2*r, 2*r);
  const size = Math.max(1, r / 155);
  phases.forEach((phase, i) => {
    const distance = (i + 1) / phases.length;
    ctx.fillStyle = `hsl(${36 - distance * 27} 100% ${78 - 24*distance}% / ${.82 - .56*distance})`;
    for (let j = 0; j < 56; j++) {
      const noise = Math.sin(i*251 + j*13.74) ** 3;
      const angle = phase + Math.PI * (j % 3) * 2/3 + noise * .64 + .2 * Math.sin(j * 17);
      const radius = distance * r * (1 + .16 * Math.sin(j * 27.2 + i));
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius + noise * size * 8;
      ctx.fillRect(x, y, size, size * 1.6);
    }
  });
};

const fern: Painter = (ctx, w, h, row) => {
  // Barnsley's iterated affine maps. Keep the seed stable while the frond bends.
  let x = 0, y = 0, seed = 37;
  const scale = Math.min(w / 6, h / 12);
  ctx.fillStyle = "rgb(112 248 191 / .78)";
  for (let i = 0; i < 14000; i++) {
    seed = seed * 16807 % 2147483647;
    const p = seed % 100;
    if (p < 1) [x, y] = [0, .16*y];
    else if (p < 86) [x, y] = [.85*x + .04*y, -.04*x + .85*y + 1.6];
    else if (p < 93) [x, y] = [.2*x - .26*y, .23*x + .22*y + 1.6];
    else [x, y] = [-.15*x + .28*y, .26*x + .24*y + .44];
    ctx.fillRect(w/2 + (x + row[Math.floor(y*10)]! * y/20) * scale, h/2 + (5-y)*scale, 1.4, 1.4);
  }
};

function characters(ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, w: number, h: number) {
  const cols = source.width, rows = source.height;
  const pixels = source.getContext("2d")!.getImageData(0, 0, cols, rows).data;
  const ramp = "  ·:;+*ox%#@";
  ctx.font = `${w / cols * 1.64}px monospace`;
  ctx.fillStyle = "rgb(149 255 177)";
  for (let y = 0; y < rows; y++) {
    let line = "";
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const light = Math.max(pixels[i]!, pixels[i+1]!) * pixels[i+3]! / 65025;
      line += ramp[Math.floor(Math.sqrt(light) * (ramp.length - 1))];
    }
    ctx.fillText(line, 0, (y+1)*h/rows);
  }
}

export function drawSurface(canvas: HTMLCanvasElement, buffer: HTMLCanvasElement, code: string, row: number[], terminal: boolean) {
  const paint = code === "fern" ? fern : orbit;
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d")!;
  const target = terminal ? buffer.getContext("2d", { willReadFrequently: true })! : ctx;
  if (terminal) {
    buffer.width = Math.max(8, Math.floor(canvas.clientWidth / 8));
    buffer.height = Math.max(5, Math.floor(canvas.clientHeight / 15));
  }
  ctx.clearRect(0, 0, w, h);
  target.save();
  if (terminal) target.scale(buffer.width/w, buffer.height/h);
  paint(target, w, h, row);
  target.restore();
  if (terminal) characters(ctx, buffer, w, h);
}
