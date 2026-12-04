import type { APIRoute } from "astro";
import sharp from "sharp";
import { resolve } from "node:path";
import { HOME } from "../lib/site";
import { MONO_WORDMARK_DESTINATION } from "../lib/brand";
import { brandRgb, brandToken } from "../lib/brand-tokens";

// The product card is the house look in dark mode.
const ground = brandToken("houseDark", "--phux-layer-ground");
const ink = brandToken("houseDark", "--phux-text-text");
const dim = brandToken("houseDark", "--phux-text-dim");
const raised = brandToken("houseDark", "--phux-layer-raised");

const xml = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
}[char]!));

// Use the same native Rune capture as the homepage.
export const GET: APIRoute = async () => {
  const header = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="${ground}"/>
    <g font-family="Helvetica Neue, Helvetica, Arial, sans-serif">
      <text x="36" y="126" fill="${ink}" font-size="40" font-weight="600" letter-spacing="-1">${xml(HOME.headline)}</text>
      <text x="36" y="161" fill="${dim}" font-size="21">The open-source terminal multiplexer for coding agents.</text>
    </g>
  </svg>`);
  const desktop = resolve("public/demos/rune-release-review/poster.webp");
  const [desktopImage, wordmark] = await Promise.all([
    sharp(desktop).resize(1128, 422, { fit: "cover", position: "north", background: raised }).png().toBuffer(),
    sharp(resolve(MONO_WORDMARK_DESTINATION)).resize({ height: 59 }).ensureAlpha()
      .linear([0, 0, 0, 1], [...brandRgb("houseDark", "--phux-text-text"), 0]).png().toBuffer(),
  ]);
  const image = await sharp(header).composite([
    {
      input: await sharp(resolve("public/brand/images/mark.svg")).resize(42, 42).png().toBuffer(),
      left: 36, top: 20,
    },
    { input: wordmark, left: 82, top: 11 },
    { input: desktopImage, left: 36, top: 190 },
  ]).png().toBuffer();
  return new Response(image, { headers: { "content-type": "image/png" } });
};
