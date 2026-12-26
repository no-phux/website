import { openSession } from "../playground/kernel";

export interface Film {
  vertex_byte(i: number): number;
  fragment_byte(i: number): number;
  aperture(seconds: number): number;
  division(seconds: number): number;
}

function program(gl: WebGL2RenderingContext, film: Film) {
  const pipeline = gl.createProgram()!;
  function attach(kind: number, byte: (i: number) => number) {
    const shader = gl.createShader(kind)!;
    const bytes: number[] = [];
    for (let b = byte(0); b; b = byte(bytes.length)) bytes.push(b);
    gl.shaderSource(shader, new TextDecoder().decode(Uint8Array.from(bytes)).trim());
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
    gl.attachShader(pipeline, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, film.vertex_byte);
  attach(gl.FRAGMENT_SHADER, film.fragment_byte);
  gl.linkProgram(pipeline);
  if (!gl.getProgramParameter(pipeline, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pipeline)!);
  gl.useProgram(pipeline);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  return (name: string) => gl.getUniformLocation(pipeline, name);
}

// Sample the actual silhouette once. Each half belongs to one of the two
// resources so that one split can separate them without rebuilding the mesh.
function silhouette(gl: WebGL2RenderingContext, ctx: CanvasRenderingContext2D) {
  const n = ctx.canvas.width;
  const mask = ctx.getImageData(0, 0, n, n).data;
  const points: number[] = [];
  for (let i = 0; i < n*n; i++) {
    if (mask[4*i+3]! > 128) points.push((i%n)/n - .5, .5 - Math.floor(i/n)/n);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return Math.floor(points.length / 4);
}

type Session = Awaited<ReturnType<typeof openSession>>;

function projection(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, film: Film, session: Session) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false })!;
  const uniform = program(gl, film);
  const count = silhouette(gl, ctx);
  const pointer = [0, 0];
  canvas.onpointermove = e => {
    pointer[0] = e.offsetX / canvas.clientWidth - .5;
    pointer[1] = e.offsetY / canvas.clientHeight - .5;
  };
  const positions = [{ x: 0, radius: 1 }, { x: 0, radius: 1 }];
  const resize = () => {
    canvas.width = canvas.height = Math.min(1280, Math.round(canvas.clientWidth * devicePixelRatio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform("size"), canvas.width, canvas.height);
  };
  resize();
  const paint = (time: number, flight: number, ink: number, instant: boolean) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniform("seconds"), time);
    gl.uniform1f(uniform("flight"), flight);
    gl.uniform1f(uniform("ink"), ink);
    gl.uniform2f(uniform("gaze"), pointer[0]!, pointer[1]!);
    const side = Math.floor(canvas.width / 1.6);
    const panes = session.layout(side, side);
    for (const [index, pos] of positions.entries()) {
      const pane = panes[index] ?? panes[0]!;
      const k = instant ? 1 : .105;
      pos.x += (pane.x + pane.width/2 - side/2 - pos.x) * k;
      pos.radius += (pane.width / side - pos.radius) * k;
      const zoom = side * pos.radius * (1 - .42 * flight);
      gl.uniform2f(uniform("centre"), pos.x, 0);
      gl.uniform2f(uniform("scale"), zoom, zoom);
      gl.uniform1f(uniform("branch"), index * (1 - pos.radius) * 2);
      gl.drawArrays(gl.POINTS, index * count, count);
    }
  };
  return { paint, resize };
}

export async function project(figure: HTMLElement, ctx: CanvasRenderingContext2D, film: Film,
  motion: MediaQueryList, start: number) {
  const canvas = figure.querySelector<HTMLCanvasElement>(".world")!;
  if (!canvas.getContext("webgl2", { alpha: false, antialias: false })) return () => {};
  const session = await openSession();
  canvas.hidden = false;
  const draw = projection(canvas, ctx, film, session);
  const cut = figure.querySelector<HTMLButtonElement>(".cut")!;
  const hold = figure.querySelector<HTMLButtonElement>(".hold")!;
  const slider = figure.querySelector("input")!;
  let paused = motion.matches;
  let visible = false;
  let time = paused ? 0 : Math.min(2.8, (performance.now() - start) / 1000);
  let last = 0;
  let frame = 0;
  function render(instant = false) {
    const split = film.division(time) === 2;
    if (split && session.resourceCount() === 1) session.split(1, 2, 0);
    if (!split && session.resourceCount() === 2) session.close(2);
    const label = split ? "Reunite" : "Split the light";
    if (cut.textContent !== label) cut.textContent = label;
    const flight = film.aperture(time);
    ctx.canvas.style.opacity = String(1 - flight);
    canvas.style.opacity = String(Math.min(1, flight + .18));
    draw.paint(time, flight, slider.valueAsNumber / 100, instant);
    canvas.dataset.panes = String(session.resourceCount());
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000/32) return;
    time = (time + Math.min(100, now-last)/1000) % 22;
    last = now;
    render();
  }
  function sync() {
    cancelAnimationFrame(frame);
    hold.textContent = paused ? "Play" : "Pause";
    if (paused || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function reset() {
    paused = true;
    time = 0;
    sync();
    render(true);
  }
  cut.onclick = () => {
    time = session.resourceCount() === 1 ? 10.5 : 16.5;
    render(paused);
  };
  hold.onclick = () => { paused = !paused; sync(); };
  motion.addEventListener("change", reset);
  new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; sync(); }).observe(figure);
  canvas.addEventListener("webglcontextlost", () => {
    paused = true;
    sync();
    canvas.hidden = true;
    ctx.canvas.style.opacity = "1";
    cut.parentElement!.hidden = true;
  });
  new ResizeObserver(() => { draw.resize(); render(true); }).observe(canvas);
  cut.parentElement!.hidden = false;
  render(true);
  sync();
  return reset;
}
