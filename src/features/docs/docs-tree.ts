/**
 * The documentation page tree: the synced pages and their folders' meta.json
 * (written by scripts/sync-docs.ts) in navigation order, in the shape of
 * fumadocs-core/page-tree's `Root`, so its pure helpers (`findNeighbour`,
 * `flattenTree`, `findPath`) read it. It replaces Fumadocs' `loader`, which
 * needs React, with the subset of its meta.json rules the docs use:
 *
 * - `"---Label---"` is a separator; `"name"` a page (`name.md`) or a folder;
 * - `"...folder"` puts a folder's children in place of the folder;
 * - `"..."` puts every page and folder not listed elsewhere, by name;
 * - `"!name"` leaves one out of `"..."`;
 * - `"[Label](/url)"` is a page item for a route outside the collection
 *   (an Astro page such as /performance);
 * - a folder with no meta.json lists its children by name; its `index.md`
 *   is the folder's own page, and its name is the meta `title` or the
 *   folder's name in title case.
 *
 * A page's URL is its file path without `.md`, with `index` dropped, under
 * `/` (trailing slashes never).
 */
import type { Folder, Item, Node, Root } from "fumadocs-core/page-tree";

export interface DocsFile<Data> {
  /** Path under the content root, with `/` separators: `reference/cli.md`. */
  readonly path: string;
  readonly data: Data;
}

export interface FolderMeta {
  readonly title?: string | undefined;
  readonly pages?: ReadonlyArray<string> | undefined;
}

export interface DocsPage<Data> {
  readonly path: string;
  readonly slugs: ReadonlyArray<string>;
  readonly url: string;
  readonly data: Data;
}

export interface DocsSource<Data> {
  /** Every page, in the order given: listed in the tree or not. */
  getPages(): ReadonlyArray<DocsPage<Data>>;
  getPage(slugs: ReadonlyArray<string>): DocsPage<Data> | undefined;
  getPageTree(): Root;
}

const ROOT_NAME = "Docs";

const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const baseOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

function slugsOf(path: string): string[] {
  const parts = path.replace(/\.mdx?$/, "").split("/");
  if (parts.at(-1) === "index") parts.pop();
  return parts;
}

function titleCase(name: string) {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

export function docsSource<Data extends { readonly title?: string | undefined; readonly nav?: string | undefined }>(
  pages: ReadonlyArray<DocsFile<Data>>,
  metas: ReadonlyArray<DocsFile<FolderMeta>>,
): DocsSource<Data> {
  const all: DocsPage<Data>[] = pages.map((file) => {
    const slugs = slugsOf(file.path);
    return { path: file.path, slugs, url: `/${slugs.join("/")}`, data: file.data };
  });
  const byPath = new Map(all.map((page) => [page.path, page]));
  const metaByDir = new Map(metas.map((file) => [dirOf(file.path), file.data]));
  const folders = new Set<string>();
  for (const page of all) {
    for (let dir = dirOf(page.path); dir !== ""; dir = dirOf(dir)) folders.add(dir);
  }

  const item = (page: DocsPage<Data>): Item => ({
    $id: page.path,
    type: "page",
    // The sidebar's short label when the page has one; the title stays the H1.
    name: page.data.nav ?? page.data.title ?? baseOf(page.path).replace(/\.mdx?$/, ""),
    url: page.url,
  });

  /** The direct children of `dir`, by name: pages first (without index), then folders. */
  function entries(dir: string): string[] {
    const names = new Set<string>();
    for (const page of all) {
      if (dirOf(page.path) === dir && baseOf(page.path) !== "index.md") names.add(baseOf(page.path).replace(/\.mdx?$/, ""));
    }
    for (const folder of folders) if (dirOf(folder) === dir) names.add(baseOf(folder));
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  function named(dir: string, name: string, listed: Set<string>): Node[] {
    listed.add(name);
    const page = byPath.get(join(dir, `${name}.md`));
    if (page) return [item(page)];
    if (folders.has(join(dir, name))) return [folder(join(dir, name))];
    return [];
  }

  /** A `[Label](/url)` entry: a page that is an Astro route, not a collection file. */
  const LINK_ENTRY = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

  function children(dir: string): Node[] {
    const meta = metaByDir.get(dir);
    const order = meta?.pages ?? ["..."];
    const listed = new Set<string>(["index"]);
    const excluded = new Set(order.filter((entry) => entry.startsWith("!")).map((entry) => entry.slice(1)));
    for (const entry of order) if (!entry.startsWith("...") && !entry.startsWith("!") && !/^---.*---$/.test(entry)) listed.add(entry);
    for (const entry of order) if (entry.startsWith("...") && entry.length > 3) listed.add(entry.slice(3));
    const out: Node[] = [];
    let separators = 0;
    for (const entry of order) {
      const separator = /^---(.*)---$/.exec(entry);
      if (separator) {
        out.push({ $id: `${dir}#${separators++}`, type: "separator", name: separator[1] });
      } else if (entry === "...") {
        for (const name of entries(dir)) if (!listed.has(name) && !excluded.has(name)) out.push(...named(dir, name, new Set()));
      } else if (entry.startsWith("...")) {
        const inner = join(dir, entry.slice(3));
        if (!folders.has(inner)) continue;
        const index = byPath.get(join(inner, "index.md"));
        const extracted = children(inner);
        // An extracted folder's own page leads its children, as Fumadocs places it.
        if (index && !extracted.some((node) => node.type === "page" && node.url === index.url)) out.push(item(index));
        out.push(...extracted);
      } else if (entry === "index") {
        const index = byPath.get(join(dir, "index.md"));
        // A folder's index is the folder's own page, except where its children are extracted.
        if (index && dir !== "" && listedAsExtracted(dir)) out.push(item(index));
      } else if (LINK_ENTRY.test(entry)) {
        const [, name, url] = LINK_ENTRY.exec(entry)!;
        out.push({ $id: `${dir}#link:${url}`, type: "page", name: name!, url: url!, external: /^https?:/.test(url!) });
      } else if (!entry.startsWith("!")) {
        out.push(...named(dir, entry, listed));
      }
    }
    return out;
  }

  /** Whether the parent of `dir` extracts it with `...name`. */
  function listedAsExtracted(dir: string) {
    const parent = metaByDir.get(dirOf(dir))?.pages ?? [];
    return parent.includes(`...${baseOf(dir)}`);
  }

  function folder(dir: string): Folder {
    const meta = metaByDir.get(dir);
    const index = byPath.get(join(dir, "index.md"));
    return {
      $id: dir,
      type: "folder",
      name: meta?.title ?? titleCase(baseOf(dir)),
      ...(index ? { index: item(index) } : {}),
      children: children(dir),
    };
  }

  const tree: Root = { $id: "root", type: "root", name: ROOT_NAME, children: children("") };
  const byUrl = new Map(all.map((page) => [page.slugs.join("/"), page]));
  return {
    getPages: () => all,
    getPage: (slugs) => byUrl.get(slugs.join("/")),
    getPageTree: () => tree,
  };
}
