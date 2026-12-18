const modes = ["browser", "desktop", "phone", "terminal"];
const stops = [0, .34, .64, .95];

// Unit step of an underdamped spring. Sample in time, not frames, so the
// compositor can play the same response at 60/120 Hz without a JS clock.
function response(t: number) {
  const s = t * .54;
  return 1 - Math.exp(-13*s) * (Math.cos(14*s) + 13/14 * Math.sin(14*s));
}
export const spring = `linear(${Array.from({ length: 55 }, (_, i) =>
  i === 54 ? 1 : response(i/54).toFixed(5)).join(",")})`;
const settle = { duration: 540, easing: spring };

// Measure the in-flight frame before replacing its animation. A reversal
// starts from exactly what the visitor sees, including a half-finished swap.
export function capturePositions(nodes: HTMLElement[], motion: MediaQueryList) {
  if (motion.matches) return () => {};
  const before = nodes.map(node => node.getBoundingClientRect());
  return () => {
    nodes.forEach(node => node.getAnimations().forEach(a => a.cancel()));
    const after = nodes.map(node => node.getBoundingClientRect());
    nodes.forEach((node, i) => {
      const a = before[i]!, b = after[i]!;
      if (!b.width || !b.height) return;
      if (!a.width) {
        node.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], settle);
        return;
      }
      const x = a.x-b.x+(a.width-b.width)/2, y = a.y-b.y+(a.height-b.height)/2;
      const sx = a.width/b.width, sy = a.height/b.height;
      // A phone can be 5x narrower. Turn it edge-on rather than stretching
      // glyphs across the entire desktop during that change of aspect ratio.
      const turn = Math.abs(Math.log(sx/sy)) > .48;
      const scale = turn ? `perspective(1150px) rotateY(${sx > sy ? -48 : 48}deg) scale(.78)` : `scale(${sx},${sy})`;
      const transform = `translate3d(${x}px,${y}px,0) ${scale}`;
      node.animate([{ transform, opacity:turn ? .35 : 1 }, { transform:"none", opacity:1 }], settle);
    });
  };
}

function bindPreview(link: HTMLAnchorElement, motion: MediaQueryList, signal: AbortSignal) {
  const screen = link.querySelector<HTMLElement>(".screen")!;
  let video: HTMLVideoElement | undefined;
  function play() {
    if (motion.matches || !link.dataset.clip || document.hidden) return;
    if (!video) {
      video = document.createElement("video");
      video.muted = video.loop = video.playsInline = true;
      video.setAttribute("aria-hidden", "true");
      video.addEventListener("playing", () => video!.classList.add("playing"), { signal });
      video.src = link.dataset.clip;
      screen.append(video);
    }
    void video.play().catch(() => { /* Interrupted hover: keep the poster. */ });
  }
  function stop() {
    video?.pause();
    video?.classList.remove("playing");
    screen.style.rotate = "";
  }
  link.addEventListener("pointermove", e => {
    if (motion.matches || e.pointerType === "touch") return;
    const r = link.getBoundingClientRect();
    const x = (e.clientX-r.left)/r.width-.5, y = (e.clientY-r.top)/r.height-.5;
    screen.style.rotate = `${-y} ${x} 0 ${Math.hypot(x,y)*18}deg`;
  }, { signal });
  link.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") play(); }, { signal });
  link.addEventListener("focus", () => { if (link.matches(":focus-visible")) play(); }, { signal });
  link.addEventListener("pointerleave", stop, { signal });
  link.addEventListener("blur", stop, { signal });
  link.addEventListener("click", stop, { signal });
  motion.addEventListener("change", stop, { signal });
  document.addEventListener("visibilitychange", stop, { signal });
  const observer = new IntersectionObserver(entries => {
    if (!entries[0]?.isIntersecting) stop();
  });
  observer.observe(link);
  signal.addEventListener("abort", () => observer.disconnect(), { once:true });
  signal.addEventListener("abort", () => video?.remove(), { once: true });
}

export function bindJourney(root: HTMLElement, motion: MediaQueryList, refresh: () => void, signal: AbortSignal) {
  const track = root.closest<HTMLElement>(".workspace")!;
  const surface = root.querySelector<HTMLElement>(".pg-window")!;
  const metal = root.querySelector<HTMLElement>(".pg-metal")!;
  const choices = root.querySelectorAll<HTMLButtonElement>("[data-mode]");
  const distance = () => Math.max(1, track.offsetHeight - root.offsetHeight);
  let frame = 0, manual = 0, current = -1;

  function show(index: number) {
    if (index === current) return;
    const previous = current;
    current = index;
    const animate = previous >= 0 && !motion.matches;
    const finish = animate ? capturePositions([surface], motion) : null;
    root.dataset.view = modes[index]!;
    root.removeAttribute("data-tools");
    root.querySelector(".pg-more")!.setAttribute("aria-expanded", "false");
    choices.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    refresh();
    finish?.();
    if (!animate) return;
    metal.getAnimations().forEach(a => a.cancel());
    const direction = Math.sign(index-previous);
    metal.animate([
      { transform:`translateY(${direction*110}%)`, opacity:0 },
      { opacity:1, offset:.32 },
      { transform:`translateY(${-direction*110}%)`, opacity:0 },
    ], { duration:440, easing:"ease-out" });
  }
  function draw() {
    frame = 0;
    if (motion.matches) return show(manual);
    const p = -track.getBoundingClientRect().top / distance();
    const index = Math.min(3, Math.max(0, Math.round(p*3.12)));
    // A small dead zone prevents bouncing between clients at a boundary.
    if (Math.abs(p*3.12-current) > .53 || current < 0) show(index);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    root.style.setProperty("--viewport", `${document.body.clientWidth}px`);
    schedule();
  }
  function go(index: number) {
    manual = index;
    if (motion.matches) show(index);
    const top = track.getBoundingClientRect().top + scrollY + (motion.matches ? 0 : distance()*stops[index]!);
    window.scrollTo({ top, behavior: motion.matches ? "instant" : "smooth" });
  }
  document.querySelectorAll<HTMLAnchorElement>(".client-deck [data-client]").forEach(link => {
    bindPreview(link, motion, signal);
    link.addEventListener("click", e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(modes.indexOf(link.dataset.client!));
      root.focus({ preventScroll:true });
    }, { signal });
  });
  choices.forEach((button, i) => button.addEventListener("click", () => go(i), { signal }));
  root.querySelector(".pg-back")!.addEventListener("click", () => go(1), { signal });
  window.addEventListener("scroll", schedule, { passive:true, signal });
  window.addEventListener("resize", resize, { signal });
  motion.addEventListener("change", () => {
    surface.getAnimations().forEach(a => a.cancel());
    metal.getAnimations().forEach(a => a.cancel());
    schedule();
  }, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once:true });
  root.style.setProperty("--viewport", `${document.body.clientWidth}px`);
  draw();
}
