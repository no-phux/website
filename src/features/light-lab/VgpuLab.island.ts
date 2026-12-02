/** The vgpu light lab (islands/vgpu/lab.ts): /concepts/vgpu and the dev-only /prototype/vgpu. */
import { defineIsland } from "../../ui/island.ts";
import { VgpuLab, vgpuLabBrowserLayer } from "./views/lab.ts";

export default defineIsland(VgpuLab, vgpuLabBrowserLayer);
