import type { APIRoute } from "astro";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Browsers, feed readers, and crawlers still request /favicon.ico without
// reading <link rel="icon">. Rasterize the brand-managed public/favicon.svg at
// build time so the two never drift. Each ICO entry is an embedded PNG.
const SIZES = [16, 32, 48] as const;

function ico(images: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0); // width
    entry.writeUInt8(size, 1); // height
    entry.writeUInt8(0, 2); // palette colors
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map(({ png }) => png)]);
}

export const GET: APIRoute = async () => {
  const svg = await readFile(resolve("public/favicon.svg"));
  const images = await Promise.all(
    SIZES.map(async (size) => ({
      size,
      png: await sharp(svg, { density: 384 }).resize(size, size).png().toBuffer(),
    })),
  );
  return new Response(new Uint8Array(ico(images)), { headers: { "content-type": "image/x-icon" } });
};
