/**
 * The documentation navigation as plain data: the sidebar's groups, the
 * active page's outline, and the conversions from the Fumadocs page tree
 * (src/features/docs/source.ts) and Astro's headings. Pure and Schema-typed, so the
 * server render and the reader island (src/features/docs/reader/reader.ts) read
 * the same shapes.
 */
import { Schema } from "effect";

export const NavPage = Schema.Struct({
  name: Schema.String,
  url: Schema.String,
  external: Schema.Boolean,
});
export type NavPage = typeof NavPage.Type;

export interface NavFolder {
  readonly kind: "folder";
  readonly name: string;
  readonly index: NavPage | null;
  readonly children: ReadonlyArray<NavNode>;
}
export interface NavPageNode extends NavPage {
  readonly kind: "page";
}
export type NavNode = NavPageNode | NavFolder;

const NavPageNode = Schema.Struct({ kind: Schema.Literal("page"), ...NavPage.fields });
export const NavNode: Schema.Codec<NavNode> = Schema.Union([
  NavPageNode,
  Schema.Struct({
    kind: Schema.Literal("folder"),
    name: Schema.String,
    index: Schema.NullOr(NavPage),
    children: Schema.Array(Schema.suspend((): Schema.Codec<NavNode> => NavNode)),
  }),
]);

/** A catalog separator's quiet, always-open label over the pages after it. */
export const NavGroup = Schema.Struct({
  label: Schema.NullOr(Schema.String),
  nodes: Schema.Array(NavNode),
});
export type NavGroup = typeof NavGroup.Type;

export const TocItem = Schema.Struct({
  depth: Schema.Number,
  title: Schema.String,
  /** `#slug` */
  url: Schema.String,
});
export type TocItem = typeof TocItem.Type;

/** The page-tree shapes this module reads (fumadocs-core/page-tree, names as text). */
type TreeItem = { readonly type: "page"; readonly name: unknown; readonly url: string; readonly external?: boolean | undefined };
type TreeSeparator = { readonly type: "separator"; readonly name?: unknown };
type TreeFolder = {
  readonly type: "folder";
  readonly name: unknown;
  readonly index?: TreeItem | undefined;
  readonly children: ReadonlyArray<TreeNode>;
};
type TreeNode = TreeItem | TreeSeparator | TreeFolder;

const text = (name: unknown) => (typeof name === "string" ? name : String(name ?? ""));

function page(item: TreeItem): NavPage {
  return { name: text(item.name), url: item.url, external: item.external === true };
}

function node(item: TreeItem | TreeFolder): NavNode {
  if (item.type === "page") return { kind: "page", ...page(item) };
  return {
    kind: "folder",
    name: text(item.name),
    index: item.index ? page(item.index) : null,
    children: item.children.flatMap((child) => (child.type === "separator" ? [] : [node(child)])),
  };
}

/** Catalog separators become group labels; empty groups are dropped. */
export function navGroups(children: ReadonlyArray<TreeNode>): ReadonlyArray<NavGroup> {
  const out: Array<{ label: string | null; nodes: NavNode[] }> = [];
  for (const child of children) {
    if (child.type === "separator") {
      out.push({ label: text(child.name), nodes: [] });
      continue;
    }
    if (out.length === 0) out.push({ label: null, nodes: [] });
    out[out.length - 1]!.nodes.push(node(child));
  }
  return out.filter((group) => group.nodes.length > 0);
}

const groupPages = (nodes: ReadonlyArray<NavNode>): ReadonlyArray<NavPage> =>
  nodes.flatMap((item) => (item.kind === "page" ? [item] : [...(item.index ? [item.index] : []), ...groupPages(item.children)]));

const holds = (group: NavGroup, pathname: string) => groupPages(group.nodes).some((item) => samePath(item.url, pathname));

/**
 * The groups the sidebar shows on `pathname`: the main path, then the one
 * shelf the reader is on. The all-docs index sits at the sidebar's foot
 * instead of in its group.
 */
export function readerGroups(
  groups: ReadonlyArray<NavGroup>,
  pathname: string,
  main: ReadonlyArray<string>,
  allDocs: string,
): ReadonlyArray<NavGroup> {
  return groups
    .map((group) => ({ ...group, nodes: group.nodes.filter((item) => item.kind === "folder" || !samePath(item.url, allDocs)) }))
    .filter((group) => group.nodes.length > 0 && (group.label === null || main.includes(group.label) || holds(group, pathname)));
}

/** Previous and next: along the main path, or within the page's own shelf. */
export function neighbours(
  groups: ReadonlyArray<NavGroup>,
  pathname: string,
  main: ReadonlyArray<string>,
): { readonly previous: NavPage | null; readonly next: NavPage | null } {
  const onPath = (group: NavGroup) => group.label === null || main.includes(group.label);
  const own = groups.find((group) => holds(group, pathname));
  if (!own) return { previous: null, next: null };
  const pages = (onPath(own) ? groups.filter(onPath) : [own]).flatMap((group) => groupPages(group.nodes));
  const at = pages.findIndex((item) => samePath(item.url, pathname));
  return { previous: pages[at - 1] ?? null, next: pages[at + 1] ?? null };
}

export function samePath(url: string, pathname: string) {
  return url.replace(/\/$/, "") === pathname.replace(/\/$/, "");
}

/** Astro's rendered headings as the page TOC: H2 to H4, anchored. */
export function tocFromHeadings(headings: ReadonlyArray<{ depth: number; slug: string; text: string }>): ReadonlyArray<TocItem> {
  return headings
    .filter((heading) => heading.depth >= 2 && heading.depth <= 4)
    .map((heading) => ({ depth: heading.depth, title: heading.text, url: `#${heading.slug}` }));
}

/**
 * The active page's outline. H2s always; H3s too while the outline stays
 * short enough to scan. Long generated references keep only their H2s.
 */
export function outline(toc: ReadonlyArray<TocItem>): ReadonlyArray<TocItem> {
  const sections = toc.filter((item) => item.depth <= 3);
  return sections.length <= 24 ? sections : toc.filter((item) => item.depth === 2);
}
