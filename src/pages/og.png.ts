import type { APIRoute } from "astro";
import sharp from "sharp";
import { resolve } from "node:path";
import { parseTokenCss } from "../lib/token-css";
import palette from "../features/home/palette.css?raw";
import { plateArtwork } from "../features/home/dither-art";
import { MONO_WORDMARK_DESTINATION } from "../lib/brand";
import { brandRgb, brandToken } from "../lib/brand-tokens";

const ground = brandToken("houseDark", "--phux-layer-ground");
const { props: colors } = parseTokenCss(palette)[0]!;
const plate = plateArtwork({
  void: colors["--home-plate-void"]!,
  plate: colors["--home-plate"]!,
  ink: colors["--home-plate-ink"]!,
  accent: colors["--home-signature"]!,
  icy: colors["--home-plate-icy"]!,
});
const rule = brandToken("houseDark", "--phux-border-base");
const text = brandToken("houseDark", "--phux-text-text");

// Match the landing: terminal multiplexer and the dither plate.
export const GET: APIRoute = async () => {
  const [wordmark, fox] = await Promise.all([
    sharp(resolve(MONO_WORDMARK_DESTINATION)).resize({ height: 42 }).ensureAlpha()
      .linear([0, 0, 0, 1], [...brandRgb("houseDark", "--phux-text-text"), 0]).png().toBuffer(),
    sharp(resolve("public/brand/images/mark.svg")).resize(32, 32).png().toBuffer(),
  ]);
  const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="${ground}"/>
    <path d="M52 92h1096" stroke="${rule}"/>
    <g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" fill="${text}">
      <text x="52" y="285" font-size="53" font-weight="600" letter-spacing="-2">Terminal</text>
      <text x="52" y="342" font-size="53" font-weight="600" letter-spacing="-2">multiplexer</text>
      <text x="52" y="404" font-size="22" fill="${colors["--home-signature"]}">SSH / Tailscale</text>
    </g>
    <svg x="445" y="133" width="715" height="447" overflow="hidden">${plate}</svg>
  </svg>`);
  const image = await sharp(backdrop).composite([
    { input: fox, left: 52, top: 34 },
    { input: wordmark, left: 90, top: 29 },
  ]).png().toBuffer();
  return new Response(image, { headers: { "content-type": "image/png" } });
};
