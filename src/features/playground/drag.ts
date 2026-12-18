const edges = ["swap", "left", "right", "top", "bottom"] as const;

function destination(e: PointerEvent, desk: HTMLElement) {
  const pane = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".pg-pane");
  if (!pane || !desk.contains(pane)) return;
  const r = pane.getBoundingClientRect();
  const x = (e.clientX - r.x) / r.width, y = (e.clientY - r.y) / r.height;
  const distances = [.26, x, 1 - x, y, 1 - y];
  const edge = distances.indexOf(Math.min(...distances));
  return { pane, edge };
}

export function bindDrag(desk: HTMLElement, drop: (from: number, to: number, edge: number) => void, signal: AbortSignal) {
  let drag: { pane: HTMLElement; x: number; y: number; pointer: number } | undefined;
  let target: ReturnType<typeof destination>;

  function clear() {
    if (drag) drag.pane.removeAttribute("data-dragging");
    if (target) target.pane.removeAttribute("data-drop");
    drag = target = undefined;
  }
  desk.addEventListener("pointerdown", e => {
    if (desk.closest('[data-view=phone]')) return;
    const el = e.target as Element;
    const pane = el.closest<HTMLElement>(".pg-pane");
    if (!pane || !e.isPrimary || e.button !== 0) return;
    if (e.pointerType === "touch" && !el.closest(".pg-name")) return;
    drag = { pane, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    pane.setPointerCapture(e.pointerId);
  }, { signal });
  desk.addEventListener("pointermove", e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.pane.dataset.dragging = "";
    if (target) target.pane.removeAttribute("data-drop");
    target = destination(e, desk);
    if (target && target.pane !== drag.pane) target.pane.dataset.drop = edges[target.edge];
  }, { signal });
  desk.addEventListener("pointerup", e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const from = Number(drag.pane.dataset.id);
    const hit = target && destination(e, desk);
    clear();
    if (hit) drop(from, Number(hit.pane.dataset.id), hit.edge);
  }, { signal });
  desk.addEventListener("lostpointercapture", clear, { signal });
  desk.addEventListener("pointercancel", clear, { signal });
}
