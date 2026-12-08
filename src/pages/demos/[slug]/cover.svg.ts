import type { APIRoute } from "astro";
import { getDemos } from "../../../lib/demos";
import { brandToken } from "../../../lib/brand-tokens";

const artwork = {
  "rune-release-review": { topic: "RELEASE REVIEW", title: "Answer from Rune.", mark: "›_", status: "Awaiting approval", tone: "needs-you" },
  "native-resource-rune": { topic: "RUNE / BROWSER PANE", title: "A browser in a pane.", mark: "▤", status: "Read-only view", tone: "working" },
  "native-resource-desktop": { topic: "DESKTOP / BROWSER PANE", title: "A browser in a pane.", mark: "▤", status: "Read-only view", tone: "working" },
  "program-status-osc7501": { topic: "PROGRAM STATUS", title: "Read it from code.", mark: "{ }", status: "Status as JSON", tone: "done" },
} as const;
const fallback = { topic: "PHUX / RECORDINGS", title: "Inside the terminal.", mark: "›_", status: "Recorded workflow", tone: "idle" };
const token = (name: string) => brandToken("houseDark", `--phux-${name}`);

export async function getStaticPaths() {
  return (await getDemos()).map(({ id }) => ({ params: { slug: id } }));
}

export const GET: APIRoute = ({ params }) => {
  const cover = artwork[params.slug as keyof typeof artwork] ?? fallback;
  const ground = token("layer-ground");
  const raised = token("layer-raised");
  const border = token("border-strong");
  const ink = token("text-text");
  const dim = token("text-dim");
  const accent = token(`status-${cover.tone}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <rect width="1280" height="720" fill="${ground}"/>
    <rect x="56" y="56" width="1168" height="608" rx="18" fill="${raised}" stroke="${border}"/>
    <path d="M56 134h1168M56 574h1168M900 134v440" stroke="${border}"/>
    <g font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="26" fill="${dim}">
      <text x="98" y="105" letter-spacing="3">${cover.topic}</text>
      <text x="98" y="630">${cover.status}</text>
    </g>
    <text x="98" y="370" font-family="system-ui, sans-serif" font-size="76" font-weight="600" letter-spacing="-3" fill="${ink}">${cover.title}</text>
    <rect x="977" y="267" width="170" height="170" rx="12" fill="${ground}" stroke="${border}"/>
    <text x="1062" y="374" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="60" fill="${accent}">${cover.mark}</text>
  </svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8" } });
};
