// The landing plate: an ordered-dither field, drawn deterministically.
// Bayer 4x4 thresholds over a silt strata gradient, an ASCII glyph band,
// and a grain pass — the texture language the product themes ship with,
// as original procedural art. No canvas, animation loop, or image download.
export interface PlateColors {
  void: string;
  plate: string;
  ink: string;
  accent: string;
  icy: string;
}

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** How much ink a cell at (x, y) in a 960x520 field carries, 0..1. */
function density(x: number, y: number): number {
  const u = x / 960;
  const v = y / 520;
  // A silt band sweeping diagonally, brightest through the middle.
  const band = Math.exp(-Math.pow((v - (0.78 - 0.55 * u)) * 2.6, 2));
  // Strata ripples inside the band, and a slow falloff to the corners.
  const strata = 0.16 * Math.sin(u * 22 + v * 9) + 0.1 * Math.sin(v * 34 - u * 6);
  const glow = Math.exp(-(Math.pow(u - 0.62, 2) + Math.pow(v - 0.42, 2)) * 3.2);
  return Math.min(1, Math.max(0, band * 0.82 + strata * band + glow * 0.34 - 0.08));
}

function ditherField(colors: PlateColors): string {
  const cell = 9;
  const buckets = new Map<string, string[]>();
  const put = (key: string, x: number, y: number, size: number) => {
    const list = buckets.get(key) ?? [];
    list.push(`M${x} ${y}h${size}v${size}h-${size}Z`);
    buckets.set(key, list);
  };
  for (let gy = 0; gy * cell < 520; gy++) {
    for (let gx = 0; gx * cell < 960; gx++) {
      const x = gx * cell;
      const y = gy * cell;
      const d = density(x + cell / 2, y + cell / 2);
      const threshold = (BAYER[gy % 4]![gx % 4]! + 0.5) / 16;
      if (d <= threshold) continue;
      const size = d > 0.78 ? 5 : d > 0.5 ? 4 : 3;
      const at = x + (cell - size) / 2;
      // Sparse accent and icy cells in the bright core; ink elsewhere.
      const pick = (gx * 31 + gy * 17) % 23;
      const key =
        d > 0.55 && pick === 0
          ? `${colors.accent}|0.9`
          : d > 0.55 && pick === 7
            ? `${colors.icy}|0.8`
            : d > 0.62
              ? `${colors.ink}|0.85`
              : d > 0.34
                ? `${colors.ink}|0.5`
                : `${colors.ink}|0.28`;
      put(key, at, y + (cell - size) / 2, size);
    }
  }
  return [...buckets]
    .map(([key, cells]) => {
      const [fill, opacity] = key.split("|");
      return `<path d="${cells.join("")}" fill="${fill}" opacity="${opacity}"/>`;
    })
    .join("");
}

function glyphBand(colors: PlateColors): string {
  const ramp = "0SX8";
  const rows = Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 72 }, (_, col) => {
      const d = density(col * 13.3, 330 + row * 26);
      const step = Math.min(ramp.length - 1, Math.floor(d * ramp.length * 1.35));
      return d < 0.16 ? " " : ramp[step];
    }).join(""),
  );
  return rows
    .map(
      (text, row) =>
        `<text x="18" y="${352 + row * 26}" fill="${colors.icy}" font-family="monospace" font-size="15" letter-spacing="3.2" xml:space="preserve" opacity="${(0.34 - row * 0.045).toFixed(2)}">${text}</text>`,
    )
    .join("");
}

export function plateArtwork(colors: PlateColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <filter id="plate-grain"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" seed="23" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <rect width="960" height="520" fill="${colors.plate}"/>
    ${ditherField(colors)}
    ${glyphBand(colors)}
    <rect width="960" height="520" filter="url(#plate-grain)" opacity=".1" style="mix-blend-mode:soft-light"/>
    <g fill="none" stroke="${colors.ink}" opacity=".35">
      <path d="M14 30V14h16M930 14h16v16M946 490v16h-16M30 506H14v-16"/>
    </g>
    <text x="18" y="500" stroke="${colors.plate}" stroke-width="4" paint-order="stroke" fill="${colors.ink}" opacity=".55" font-family="monospace" font-size="12" letter-spacing="1.6">--texture-graphite-plate · bayer 4x4 · pixel 4px</text>
    <text x="942" y="34" stroke="${colors.plate}" stroke-width="4" paint-order="stroke" fill="${colors.accent}" opacity=".9" font-family="monospace" font-size="12" letter-spacing="1.6" text-anchor="end">01/10</text>
  </svg>`;
}
