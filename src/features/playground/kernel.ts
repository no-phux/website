import url from "./phux.wasm?url";

type Kernel = WebAssembly.Exports & {
  memory: WebAssembly.Memory;
  start(): number;
  resource_count(): number;
  resource_tag(id: number): number;
  split(target: number, id: number, stacked: number): number;
  close(target: number): number;
  relocate(from: number, to: number, edge: number): number;
  resize(index: number, position: number, width: number, height: number): void;
  layout(width: number, height: number): number;
};

export async function openSession() {
  const response = await fetch(url);
  if (!response.ok) throw new Error("PHUX module unavailable");
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {
    host: { now: Date.now, random: () => crypto.getRandomValues(new Uint32Array(1))[0]! },
  });
  const kernel = instance.exports as Kernel;
  if (!kernel.start()) throw new Error("Cannot create PHUX session");
  function records(start: number, end: number) {
    const data = new Uint32Array(kernel.memory.buffer, offset, 35);
    const rects = [];
    for (let i = start; i < end && data[i]; i += 5) {
      rects.push({ id: data[i]!, x: data[i+1]!, y: data[i+2]!, width: data[i+3]!, height: data[i+4]! });
    }
    return rects;
  }
  let offset = kernel.layout(1, 1);
  return {
    split: kernel.split,
    resourceCount: kernel.resource_count,
    tag: (id: number) => (kernel.resource_tag(id) >>> 0).toString(16).padStart(8, "0"),
    close: kernel.close,
    relocate: kernel.relocate,
    resize: kernel.resize,
    dividers: () => records(20, 35),
    layout(width: number, height: number) {
      offset = kernel.layout(width, height);
      return records(0, 20);
    },
  };
}
