/**
 * The light lab's address: which concept is showing, and the flags that open
 * it as a phone controller, inside the homepage's frame, with fabric controls
 * or with performance measurement. The lab is a client-only island, so these
 * are read from the browser's location when it mounts and on Back/Forward.
 */
import { isBrowserConcept } from "../../components/prototype/vgpu/transport";

export const variantIds = ["persistence", "instrument", "machine", "observatory", "combo"] as const;
export type Variant = "all" | (typeof variantIds)[number];

export const variants = [
  { id: "persistence", number: "01", name: "Keep the thread", short: "Continuity", description: "A window goes. The work stays.", color: [.64, .51, .88], art: 0 },
  { id: "instrument", number: "02", name: "The living field", short: "Intent", description: "A thought becomes a different world.", color: [1, .45, .19], art: 1 },
  { id: "machine", number: "03", name: "A federation of possibilities", short: "Federation", description: "Work and play. On the same pipes.", color: [.29, .72, .77], art: 2 },
  { id: "observatory", number: "04", name: "The shared observatory", short: "Observatory", description: "Different payloads. One language.", color: [.43, .58, .9], art: 3 },
  { id: "combo", number: "05", name: "Everything that runs", short: "All together", description: "The current demo, with the whole world around it.", color: [.73, .54, .96], art: 1 },
] as const;
export type VariantItem = (typeof variants)[number];

export const labPath = () => (isBrowserConcept ? "/concepts/vgpu" : "/prototype/vgpu");
export const urlFor = (id: string) => `${labPath()}?variant=${id}`;

export function readVariant(search: string): Variant {
  const value = new URLSearchParams(search).get("variant");
  return variants.some((item) => item.id === value) ? (value as Variant) : "all";
}

export type LabLocation = {
  readonly variant: Variant;
  readonly controller: boolean;
  readonly embedded: boolean;
  readonly controls: boolean;
  readonly perf: boolean;
};

export function readLabLocation(): LabLocation {
  if (typeof location === "undefined") return { variant: "all", controller: false, embedded: false, controls: false, perf: false };
  const search = new URLSearchParams(location.search);
  return {
    variant: readVariant(location.search),
    controller: search.get("controller") === "phone",
    embedded: search.get("embedded") === "home",
    controls: search.has("controls"),
    perf: search.has("perf"),
  };
}
