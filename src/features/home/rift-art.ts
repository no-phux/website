// A deterministic cut through the page: distorted strata, a burnt rim, and a dark core.
// Used at two sizes, without a canvas, animation loop, or image download.
export interface RiftColors { void: string; rock: string; ember: string; heat: string }

function contour(radius: number, phase: number) {
  return Array.from({ length: 128 }, (_, i) => {
    const t = i / 128 * Math.PI * 2;
    const ripple = Math.sin(3 * t + phase) * 0.045 + Math.cos(7 * t - phase) * 0.038
      + Math.sin(13 * t + phase) * 0.022 + Math.cos(31 * t + phase) * 0.012;
    const r = radius * (1 + ripple);
    const x = 480 + Math.cos(t) * r + Math.sin(t) * r * .22;
    const y = 260 + Math.sin(t) * r * .78;
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("") + "Z";
}

export function riftArtwork({ void: core, rock, ember, heat }: RiftColors) {
  const rings = Array.from({ length: 34 }, (_, i) => {
    const radius = 133 + i * (2.45 + i * .075);
    const warm = 1 - i / 35;
    return `<path d="${contour(radius, .7 + i * .032)}" stroke="${i % 5 === 0 ? heat : ember}" stroke-width="${i % 5 === 0 ? 1.1 : .65}" opacity="${(warm * (i % 3 === 0 ? .48 : .22)).toFixed(2)}"/>`;
  }).join("");
  const specks = Array.from({ length: 120 }, (_, i) => {
    const t = i * 2.39996;
    const r = 140 + (i * 167 % 240);
    const x = 480 + Math.cos(t) * r;
    const y = 260 + Math.sin(t) * r * .78;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i % 9 === 0 ? 1.4 : .65}" opacity="${i % 7 === 0 ? .65 : .27}"/>`;
  }).join("");
  const rim = contour(128, .79);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="rift-field"><stop stop-color="${ember}" stop-opacity=".82"/><stop offset=".37" stop-color="${ember}" stop-opacity=".34"/><stop offset=".86" stop-color="${rock}" stop-opacity="0"/></radialGradient>
      <linearGradient id="rift-rim" x2=".85" y2="1"><stop stop-color="${ember}" stop-opacity=".2"/><stop offset=".36" stop-color="${heat}"/><stop offset=".62" stop-color="${ember}"/><stop offset="1" stop-color="${heat}" stop-opacity=".7"/></linearGradient>
      <filter id="rift-grain"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" seed="23" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
      <clipPath id="rift-core"><path d="${rim}"/></clipPath>
    </defs>
    <rect width="960" height="520" fill="${rock}"/>
    <ellipse cx="480" cy="260" rx="440" ry="290" fill="url(#rift-field)"/>
    <rect width="960" height="520" filter="url(#rift-grain)" opacity=".12" style="mix-blend-mode:soft-light"/>
    <g fill="none">${rings}</g>
    <g fill="${heat}">${specks}</g>
    <path d="${rim}" fill="${core}" stroke="url(#rift-rim)" stroke-width="2.3"/>
    <g clip-path="url(#rift-core)">
      <path d="M480 156v208M360 260h240" stroke="${ember}" opacity=".2" stroke-dasharray="2 7"/>
      <circle cx="480" cy="260" r="29" fill="none" stroke="${ember}" opacity=".34"/>
      <path d="M466 249l11 11-11 11m18 0h13" fill="none" stroke="${heat}" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
  </svg>`;
}
