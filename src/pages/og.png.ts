import type { APIRoute } from "astro";
import sharp from "sharp";
import { resolve } from "node:path";
import { HOME } from "../lib/site";
import { MONO_WORDMARK_DESTINATION } from "../lib/brand";
import { brandRgb, brandToken } from "../lib/brand-tokens";
import { parseTokenCss } from "../lib/token-css";
import palette from "../features/home/palette.css?raw";

const ground = brandToken("houseDark", "--phux-layer-ground");
const campaign = parseTokenCss(palette)[0]!.props;
const acid = campaign["--home-acid"];
const ink = campaign["--home-ink"];
const violet = campaign["--home-violet"];

const xml = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
}[char]!));

// Use the same native Rune capture as the homepage.
export const GET: APIRoute = async () => {
  const [desktop, phone, wordmark, fox] = await Promise.all([
    sharp(resolve("public/product/rune-review-light.webp")).resize(640).png().toBuffer(),
    sharp(resolve("public/product/browser-phone.webp")).resize(126).png().toBuffer(),
    sharp(resolve(MONO_WORDMARK_DESTINATION)).resize({ height: 59 }).ensureAlpha()
      .linear([0, 0, 0, 1], [...brandRgb("houseDark", "--phux-text-text"), 0]).png().toBuffer(),
    sharp(resolve("public/brand/images/mark.svg")).resize(42, 42).png().toBuffer(),
  ]);
  const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630">
    <defs>
      <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 24V0H24" stroke="${ink}" opacity=".22" fill="none"/></pattern>
    </defs>
    <rect width="1200" height="630" fill="${ground}"/>
    <rect x="24" y="88" width="418" height="518" rx="16" fill="${acid}"/>
    <rect x="452" y="88" width="724" height="518" rx="16" fill="${violet}"/>
    <rect x="452" y="88" width="724" height="518" rx="16" fill="url(#grid)"/>
    <g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" fill="${ink}">
      <text x="60" y="337" font-size="63" font-weight="800" letter-spacing="-4">${xml(HOME.heroLines[0])}</text>
      <text x="60" y="398" font-size="63" font-weight="800" letter-spacing="-4">${xml(HOME.heroLines[1])}</text>
      <text x="60" y="485" font-size="23">The open-source terminal</text>
      <text x="60" y="515" font-size="23">multiplexer for coding agents.</text>
    </g>
    <g transform="translate(493 227) rotate(-11 320 149)">
      <rect x="-6" y="-6" width="652" height="310" rx="12" fill="${ink}"/>
      <image width="640" height="298" xlink:href="data:image/png;base64,${desktop.toString("base64")}"/>
    </g>
    <g transform="translate(1004 309) rotate(10 62 130)">
      <rect x="-6" y="-6" width="138" height="286" rx="14" fill="${ink}"/>
      <image width="126" height="273" xlink:href="data:image/png;base64,${phone.toString("base64")}"/>
    </g>
  </svg>`);
  const image = await sharp(backdrop).composite([
    { input: fox, left: 24, top: 22 },
    { input: wordmark, left: 71, top: 13 },
  ]).png().toBuffer();
  return new Response(image, { headers: { "content-type": "image/png" } });
};
