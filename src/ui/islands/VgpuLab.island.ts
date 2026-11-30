/** The vgpu light lab (islands/vgpu/lab.ts): /concepts/vgpu and the dev-only /prototype/vgpu. */
import { defineIsland } from "../island.ts";
import { VgpuLab, vgpuLabBrowserLayer } from "./vgpu/lab.ts";

export default defineIsland(VgpuLab, vgpuLabBrowserLayer);
