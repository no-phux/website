/**
 * The light lab's server half: a client-only island (its first frame needs
 * WebGPU and the browser's location), with no fallback content, as before.
 */
import { renderClientOnly } from "../render.ts";
import { VgpuLab } from "../islands/vgpu/lab.ts";

export const renderVgpuLab = () => renderClientOnly("VgpuLab", VgpuLab, {}, { load: "eager" });
