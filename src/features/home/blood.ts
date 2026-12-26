import moduleUrl from "../../../blood/landing.wasm?url";
import { project, type Film } from "./world";

interface Ink {
  progress(ms: number): number;
  front(x: number, percent: number): number;
  shade(x: number, y: number): number;
}

function press(ctx: CanvasRenderingContext2D, ink: Ink) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = new Uint32Array(image.data.buffer);
  const silver = pixels.slice();
  const red = silver.map((pixel, i) => {
    return (pixel & 0xff000000) | ink.shade(i % width, Math.floor(i / width));
  });
  return (percent: number) => {
    for (let x = 0; x < width; x++) {
      const edge = ink.front(x, percent) * width;
      for (let i = x; i < pixels.length; i += width) {
        pixels[i] = i < edge ? red[i] : silver[i];
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}

export async function printFox() {
  const figure = document.querySelector<HTMLElement>(".blood figure")!;
  const mark = figure.querySelector("img")!;
  const canvas = figure.querySelector("canvas")!;
  const slider = figure.querySelector("input")!;
  const [binary] = await Promise.all([fetch(moduleUrl).then(r => r.arrayBuffer()), mark.decode()]);
  const { instance } = await WebAssembly.instantiate(binary);
  const ink = instance.exports as unknown as Ink & Film;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(mark, 0, 0, canvas.width, canvas.height);
  const paint = press(ctx, ink);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  const start = performance.now();
  let stopFilm = () => {};
  function show(percent: number) {
    cancelAnimationFrame(frame);
    slider.valueAsNumber = percent;
    paint(percent);
    figure.parentElement!.style.setProperty("--ink", `${percent}%`);
  }
  function step(now: number) {
    const percent = motion.matches ? 100 : ink.progress(now - start);
    show(percent);
    if (percent < 100) frame = requestAnimationFrame(step);
  }
  function scrub(percent: number) {
    show(percent);
    stopFilm();
  }
  slider.oninput = () => scrub(slider.valueAsNumber);
  for (const button of figure.querySelectorAll<HTMLButtonElement>("button[data-position]")) {
    button.onclick = () => scrub(Number(button.dataset.position));
  }
  step(start);
  mark.hidden = true;
  canvas.hidden = false;
  figure.querySelector("figcaption")!.hidden = false;
  stopFilm = await project(figure, ctx, ink, motion, start);
}
