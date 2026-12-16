import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [, , repo, revision = "origin/main", promo] = process.argv;
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
if (git("rev-parse", "--is-shallow-repository") !== "false") throw Error("Full history required");
const tip = git("rev-parse", "--verify", `${revision}^{commit}`);
const main = new Set(git("rev-list", "--first-parent", tip).split("\n"));
const rows = git("log", "--reverse", "--topo-order", "--format=%H %cs %P", tip).split("\n");
const positions = new Map();
const fans = [];
let height = 0;
let merges = 0;
let latest = "";
const history = rows.map((line, i) => {
  const [hash, date, parent, ...sides] = line.trim().split(" ");
  const onMain = main.has(hash);
  // Give short-lived merges breathing room without dropping linear history.
  height += (onMain ? 1 : 2) + sides.length * 82;
  const base = positions.get(parent) ?? 0;
  positions.set(hash, onMain ? height : base);
  if (sides.length) merges++;
  // A merged topic can contain commits older than the current trunk.
  if (date > latest) latest = date;
  for (const side of sides) {
    fans.push({ start: positions.get(side), end: height, seed: parseInt(side.slice(0, 8), 16) });
  }
  return { height, date: latest, commits: i + 1, merges, onMain };
});
console.log(tip, history.at(-1));

const dir = "public/gitviz";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
try {
  const page = await browser.newPage();
  await page.evaluate(async ({ history, fans, height, font, mark, vertical }) => {
    const canvas = document.createElement("canvas");
    canvas.width = vertical ? 1080 : 640;
    canvas.height = vertical ? 1920 : 640;
    document.fonts.add(await new FontFace("Paper", `url(data:font/woff2;base64,${font})`).load());
    const c = canvas.getContext("2d", { alpha: false });
    const H = vertical ? 960 : 540;
    const { sin, cos, min, max, sqrt } = Math;
    const clamp = x => min(1, max(0, x));
    const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
    const palette = ["#ff6f3c", "#ffac72", "#8fd3e8", "#7bc0a0", "#a99aff", "#ff8050"];
    const ribbons = fans.map(({ start, end, seed }, index) => {
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      const angle = index * 0.54 + random() * 0.8;
      const radius = 45 + 105 * random() + min(40, sqrt(end - start));
      const color = palette[Math.floor(index / 5) % palette.length];
      const strands = Array.from({ length: 38 }, (_, j) => ({
        r: radius * (0.52 + j / 76 + random() * 0.18),
        a: angle + j / 90 + random() * 0.19,
        lift: radius * (j / 180 + random() * 0.08 - 0.13),
        curl: 0.25 + random() * 0.55,
      }));
      return { start, end, color, strands };
    });
    function camera(t) {
      const progress = ease(t / 0.84);
      const head = progress * height;
      const zoom = 1 + 1.6 * (1 - ease((t - 0.42) / 0.45));
      const orbit = 4.5 * t + 0.5 * sin(5 * t);
      const scale = (H - 130) * zoom / height;
      const y = h => H - 93 - scale * (h - max(0, head - height / zoom)) * 0.93;
      const x = h => 270 + 29 * sin(h / 805 + orbit) + 12 * cos(h / 357 - orbit) + 2 * sin(h / 61);
      return { head, zoom, orbit, x, y };
    }

    function drawFans({ head, zoom, orbit, x, y }) {
      for (const { start, end, color, strands } of ribbons) {
        if (end > head + 160 || y(end) > H + 120) continue;
        const growth = ease((head - end + 160) / 160);
        c.strokeStyle = color;
        for (const { r, a, lift, curl } of strands) {
          const depth = sin(a + orbit);
          const width = r * growth * sqrt(zoom);
          const dx = width * cos(a + orbit);
          const dy = growth * (lift + depth * r * 0.17);
          c.globalAlpha = growth * (0.062 + depth * 0.029);
          c.beginPath();
          c.moveTo(x(start), y(start));
          c.bezierCurveTo(x(start) + dx * curl, y(start) - dy,
            x(end) + dx * 0.87, y(end) + dy + 12, x(end) + dx, y(end) - dy);
          c.bezierCurveTo(x(end) + dx * 0.87, y(end) - dy + 4,
            x(end) + width * cos(a + orbit + curl) * 0.36, y(end) + dy, x(end), y(end));
          c.stroke();
        }
      }
      c.globalAlpha = 0.28;
      c.filter = "blur(6px)";
      c.drawImage(canvas, 0, 0, 540, H);
      c.filter = "none";
    }

    function drawTrunk({ head, x, y }) {
      c.strokeStyle = "#eef0f2";
      c.globalAlpha = 0.92;
      c.beginPath();
      let current = history[0];
      for (const row of history) {
        if (row.height > head) break;
        current = row;
        if (row.onMain) c.lineTo(x(row.height), y(row.height));
      }
      c.stroke();
      c.fillStyle = "#ffac72";
      c.beginPath();
      c.arc(x(head), y(head), 2.5, 0, 2 * Math.PI);
      c.fill();
      return current;
    }

    function drawStats(current) {
      const shade = c.createRadialGradient(85, H - 40, 65, 85, H - 40, 141);
      shade.addColorStop(0, mark.colors.dark);
      shade.addColorStop(1, "transparent");
      c.fillStyle = shade;
      c.fillRect(0, H - 190, 235, 190);
      c.font = "17px Paper";
      c.fillStyle = "#eef0f2";
      const date = new Date(current.date).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
      const lines = [date, `${current.commits.toLocaleString("en-US")} commits`, `${current.merges} merges`];
      lines.forEach((line, i) => c.fillText(line, 28, H - 70 + i * 22));
    }

    window.frame = (t, still) => {
      c.setTransform(canvas.width / 540, 0, 0, canvas.width / 540, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = mark.colors.dark;
      c.fillRect(0, 0, 540, H);
      const view = camera(t);
      c.globalCompositeOperation = "lighter";
      c.lineWidth = vertical ? 0.46 : 0.68;
      drawFans(view);
      const current = drawTrunk(view);
      c.globalCompositeOperation = "source-over";
      drawStats(current);
      c.fillStyle = mark.colors.dark;
      c.globalAlpha = max(1 - ease(t / 0.035), ease((t - 0.9) / 0.055));
      c.fillRect(0, 0, 540, H);
      if (vertical && t > 0.94) {
        c.globalAlpha = ease((t - 0.94) / 0.025);
        c.fillStyle = mark.colors.light;
        for (const glyph of mark.glyphs) {
          c.setTransform(12, 0, 0, 12, 360 + glyph.x * 12, 900);
          c.fill(new Path2D(glyph.path), "evenodd");
        }
      }
      return canvas.toDataURL(still ? "image/png" : "image/jpeg", 0.97).split(",")[1];
    };
  }, { history, fans, height, vertical: Boolean(promo),
    font: readFileSync("public/fonts/PaperMono.woff2", "base64"),
    mark: JSON.parse(readFileSync("public/brand/wordmark.json")) });
  const frame = async (t, still = false) =>
    Buffer.from(await page.evaluate(([t, still]) => window.frame(t, still), [t, still]), "base64");
  if (!promo) writeFileSync(`${dir}/history.png`, await frame(0.87, true));
  if (!process.env.STILL_ONLY) await encode(frame);
} finally {
  await browser.close();
}

async function encode(frame) {
  const fps = promo ? 30 : 24;
  const count = fps * (promo ? 50 : 12);
  const options = ["-loglevel", "error", "-y", "-filter_threads", "1", "-threads", "2"];
  const mp4 = promo || `${dir}/history.mp4`;
  const encoder = spawn("ffmpeg", [...options, "-f", "image2pipe", "-framerate", String(fps),
    "-i", "-", "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", promo ? "17" : "23",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], { stdio: ["pipe", "inherit", "inherit"] });
  const done = once(encoder, "close");
  for (let i = 0; i < count; i++) {
    if (!encoder.stdin.write(await frame(i / count))) await once(encoder.stdin, "drain");
  }
  encoder.stdin.end();
  if ((await done)[0] !== 0) throw Error("MP4 encode failed");
  if (!promo) {
    execFileSync("ffmpeg", [...options, "-i", mp4, "-threads", "2", "-c:v", "libvpx-vp9",
      "-cpu-used", "4", "-crf", "34", "-b:v", "0", `${dir}/history.webm`]);
    execFileSync("ffmpeg", [...options, "-i", mp4, "-vf",
      "fps=10,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none",
      "-loop", "0", `${dir}/history.gif`]);
  }
}
