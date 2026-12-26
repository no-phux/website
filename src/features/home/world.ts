import moduleUrl from "../../../blood/landing.wasm?url";
import { openSession } from "../playground/kernel";

interface Film {
  vertex_byte(i: number): number;
  fragment_byte(i: number): number;
  exposure(seconds: number): number;
  division(seconds: number): number;
  approach(seconds: number): number;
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
  const locations = new Map<string, WebGLUniformLocation>();
  return (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(pipeline, name)!);
    return locations.get(name)!;
  };
}

type Session = Awaited<ReturnType<typeof openSession>>;

function projection(gl: WebGL2RenderingContext, film: Film, session: Session) {
  const uniform = program(gl, film);
  const canvas = gl.canvas as HTMLCanvasElement;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  canvas.onpointermove = e => {
    targetX = e.offsetX / canvas.clientWidth - .5;
    targetY = e.offsetY / canvas.clientHeight - .5;
  };
  canvas.onpointerleave = () => { targetX = targetY = 0; };
  // Limit the fragment workload on high-density displays.
  let budget = matchMedia("(pointer: coarse), (max-width: 44rem)").matches ? 770_000 : 1_800_000;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio, Math.sqrt(budget / (w * h)));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.uniform2f(uniform("screenSize"), canvas.width, canvas.height);
  }
  function reduceResolution() {
    const pixels = canvas.width * canvas.height;
    if (pixels <= 360_000) return;
    budget = Math.max(350_000, pixels * .72);
    resize();
  }
  function paint(time: number, silver: boolean, manual: boolean) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniform("seconds"), time);
    gl.uniform1f(uniform("zoom"), film.approach(time));
    gl.uniform1f(uniform("red"), silver ? film.exposure(time) : 1);
    gl.uniform1f(uniform("manual"), Number(manual));
    x += (targetX - x) * .09;
    y += (targetY - y) * .09;
    gl.uniform2f(uniform("gaze"), x, y);
    for (const pane of session.layout(canvas.width, canvas.height)) {
      const bottom = canvas.height - pane.y - pane.height;
      gl.viewport(pane.x, bottom, pane.width, pane.height);
      gl.uniform2f(uniform("dimensions"), pane.width, pane.height);
      gl.uniform2f(uniform("origin"), pane.x, bottom);
      gl.uniform1f(uniform("branch"), pane.id - 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }
  return { resize, paint, reduceResolution };
}

// Only count active frames. Pauses and tab switches are not GPU stalls.
function frameBudget(reduce: () => void) {
  let slow = 0, samples = 0;
  return (elapsed: number) => {
    if (elapsed > 52) slow++;
    if (++samples < 24) return;
    if (slow > 12) reduce();
    slow = samples = 0;
  };
}

function label(button: HTMLButtonElement, text: string) {
  button.title = text;
  button.setAttribute("aria-label", text);
}

function cinema(canvas: HTMLCanvasElement) {
  const button = document.querySelector<HTMLButtonElement>(".blood .cinema")!;
  const cover = canvas.closest("article")!;
  function set(active: boolean) {
    cover.toggleAttribute("data-cinema", active);
    button.setAttribute("aria-pressed", String(active));
    button.title = active ? "Exit film (Esc)" : "Film only";
    if (active) window.scrollTo(0, 0);
  }
  button.onclick = () => set(!cover.hasAttribute("data-cinema"));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") set(false);
  });
  canvas.addEventListener("webglcontextlost", () => set(false));
}

function transport(canvas: HTMLCanvasElement, session: Session, film: Film,
  draw: ReturnType<typeof projection>) {
  const cut = document.querySelector<HTMLButtonElement>(".blood .cut")!;
  const hold = document.querySelector<HTMLButtonElement>(".blood .hold")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const cue = Number.parseFloat(new URLSearchParams(location.search).get("t") ?? "");
  const pinned = cue >= 0 && cue < 32;
  let paused = motion.matches || pinned, visible = false;
  let silver = pinned || !paused, time = pinned ? cue : 0, last = 0, frame = 0;
  let manual = false;
  const measure = frameBudget(() => draw.reduceResolution());

  function panes(count: number) {
    if (count === session.resourceCount()) return;
    if (count === 2) session.split(1, 2, Number(canvas.width < canvas.height));
    else session.close(2);
    canvas.dataset.panes = String(session.resourceCount());
    label(cut, session.resourceCount() === 1 ? "Split pane" : "Close second pane");
  }
  function tick(now: number) {
    if (now - last < 1000/32) {
      frame = requestAnimationFrame(tick);
      return;
    }
    measure(now - last);
    const before = film.division(time);
    time += Math.min(100, now - last) / 1000;
    last = now;
    if (time >= 32) {
      time -= 32;
      silver = false;
    }
    const after = film.division(time);
    if (before !== after) {
      manual = false;
      panes(after);
    }
    draw.paint(time, silver, manual);
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    label(hold, paused ? "Play" : "Pause");
    if (paused || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  cut.onclick = () => {
    panes(session.resourceCount() === 1 ? 2 : 1);
    manual = session.resourceCount() === 2;
    draw.paint(time, silver, manual);
  };
  hold.onclick = () => { paused = !paused; sync(); };
  motion.addEventListener("change", () => { paused = motion.matches; sync(); });
  const visibility = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; sync(); });
  const size = new ResizeObserver(() => {
    const stacked = canvas.width < canvas.height;
    draw.resize();
    if (stacked !== (canvas.width < canvas.height) && session.resourceCount() === 2) {
      panes(1);
      panes(2);
    }
    draw.paint(time, silver, manual);
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    visible = false;
    cancelAnimationFrame(frame);
    visibility.disconnect();
    size.disconnect();
    canvas.hidden = true;
    cut.parentElement!.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    draw = projection(canvas.getContext("webgl2")!, film, session);
    canvas.hidden = false;
    cut.parentElement!.hidden = false;
    size.observe(canvas);
    visibility.observe(canvas);
  });
  canvas.hidden = false;
  draw.resize();
  canvas.dataset.panes = "1";
  panes(film.division(time));
  draw.paint(time, silver, manual);
  cut.parentElement!.hidden = false;
  visibility.observe(canvas);
  size.observe(canvas);
  sync();
}

export async function screen() {
  const canvas = document.querySelector<HTMLCanvasElement>(".blood .world")!;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  const [binary, session] = await Promise.all([fetch(moduleUrl).then(r => r.arrayBuffer()), openSession()]);
  const { instance } = await WebAssembly.instantiate(binary);
  const film = instance.exports as unknown as Film;
  transport(canvas, session, film, projection(gl, film, session));
  cinema(canvas);
}
