// A scroll-scrubbed band of reflective liquid. Compute a small height field
// only during the wipe; the browser scales it over the live panes.
function mercury(canvas: HTMLCanvasElement, t: number) {
  canvas.hidden = t <= 0 || t >= 1;
  if (canvas.hidden) return;
  const w = 420, h = 240;
  if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(w, h);
  for (let x = 0; x < w; x++) {
    const u = x / w;
    const front = 1.6 - 2.2*t + .13*Math.sin(7*u + 5*t) + .05*Math.cos(17*u - 7*t);
    for (let y = 0; y < h; y++) {
      const d = y/h - front;
      if (Math.abs(d) > .32) continue;
      const fold = Math.sin(12*u + d*9 + t*6) + .32*Math.sin(u*24 - d*16);
      const spec = Math.sin(19*d + 2*fold + Math.sin(31*d - 9*u));
      const light = 45 + 170 * (.5+.5*spec)**2 + 80*Math.exp(-Math.abs(spec)*12);
      const i = 4*(y*w+x);
      image.data[i] = light + 32*fold;
      image.data[i+1] = light + 12;
      image.data[i+2] = light + 32 - 38*fold;
      image.data[i+3] = 255 * Math.max(0, 1-(d/.32)**2)**2;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function smooth(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t*t*(3-2*t);
}

export function bindJourney(root: HTMLElement, motion: MediaQueryList, refresh: () => void, signal: AbortSignal) {
  const track = root.closest<HTMLElement>(".workspace")!;
  const canvas = root.querySelector<HTMLCanvasElement>(".pg-metal")!;
  const choices = root.querySelectorAll<HTMLButtonElement>("[data-mode]");
  const modes = ["browser", "desktop", "terminal"];
  const distance = () => track.offsetHeight - root.offsetHeight;
  let frame = 0;
  let manual = 0;
  function draw() {
    frame = 0;
    const top = track.getBoundingClientRect().top;
    const progress = motion.matches ? manual : -top / Math.max(1, distance());
    const desktop = smooth((progress - .05) / .31);
    const terminal = smooth((progress - .56) / .29);
    const mode = modes[terminal >= .5 ? 2 : desktop >= .5 ? 1 : 0]!;
    root.style.setProperty("--viewport", `${document.body.clientWidth}px`);
    root.style.setProperty("--desktop", String(desktop));
    root.style.setProperty("--console", String(terminal));
    root.style.setProperty("--mac", String(desktop - terminal));
    root.style.setProperty("--beam", String(4 * terminal * (1-terminal)));
    mercury(canvas, motion.matches ? 0 : (progress - .07) / .29);
    if (root.dataset.view === mode) return;
    root.dataset.view = mode;
    choices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
    refresh();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  choices.forEach((button, index) => button.addEventListener("click", () => {
    manual = [0, .45, .93][index]!;
    if (motion.matches) return draw();
    const top = track.getBoundingClientRect().top + scrollY + distance()*manual;
    window.scrollTo({ top, behavior: "smooth" });
  }, { signal }));
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  motion.addEventListener("change", schedule, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
  draw();
}
