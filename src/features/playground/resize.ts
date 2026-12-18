import type { openSession } from "./kernel";

export function bindDividers(desk: HTMLElement, session: Awaited<ReturnType<typeof openSession>>, refresh: () => void, signal: AbortSignal) {
  const handles = Array.from(desk.querySelectorAll<HTMLElement>(".pg-divider"));
  handles.forEach((handle, index) => {
    const vertical = () => handle.getAttribute("aria-orientation") === "vertical";
    function move(position: number) {
      session.resize(index, position, desk.clientWidth, desk.clientHeight);
      refresh();
    }
    handle.addEventListener("pointerdown", event => handle.setPointerCapture(event.pointerId), { signal });
    handle.addEventListener("pointermove", event => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const bounds = desk.getBoundingClientRect();
      move(vertical() ? event.clientX - bounds.x : event.clientY - bounds.y);
    }, { signal });
    handle.addEventListener("keydown", event => {
      const keys = vertical() ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      move(Number(handle.getAttribute("aria-valuenow")) + (event.key === keys[0] ? -16 : 16));
    }, { signal });
  });
  return (hide: boolean) => {
    const rects = session.dividers();
    handles.forEach((handle, i) => {
      const r = rects[i];
      handle.hidden = hide || !r;
      if (hide || !r) return;
      const vertical = r.width === 1;
      handle.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
      handle.setAttribute("aria-valuenow", String(vertical ? r.x : r.y));
      handle.setAttribute("aria-valuemax", String(vertical ? desk.clientWidth : desk.clientHeight));
      Object.assign(handle.style, {
        insetInlineStart: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`,
      });
    });
  };
}
