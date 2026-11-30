/** Pixel boxes and wire edges for the fabric's absolutely placed views. */
import type { FabricSession } from "../../../../components/prototype/vgpu/fabric";
import type { Rect } from "../../../../components/prototype/vgpu/fabric-layout";

export type Edge = { id: string; path: string; start: { x: number; y: number }; end: { x: number; y: number }; session: FabricSession | undefined; leaving: boolean; collapsed: boolean };
export const px = (value: number) => `${value}px`;
export const box = (rect: Rect) => ({ left: px(rect.x), top: px(rect.y), width: px(rect.w), height: px(rect.h) });
