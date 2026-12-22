import { describe, expect, test } from "bun:test";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { NAV_LABEL_LIMIT, NAV_LABELS, discover, fitLabel } from "./docs-catalog";
import { loadSitePages } from "./site-pages";
import { docsSource } from "../src/features/docs/docs-tree";
import { writeDocumentation } from "./docs-output";
import { guide, metadata, revision, siteRevision, source, state, useDocsSyncRoot, versions } from "./docs-sync.harness";

useDocsSyncRoot();

async function writeSite() {
  const { entries, unpublished } = await discover(state.docs);
  const out = join(state.root, "out");
  await mkdir(out);
  const result = await writeDocumentation(out, entries, revision, versions, siteRevision, unpublished);
  return { out, result };
}

describe("flat page frontmatter", () => {
  test("honors group, order, slug, title and description, and strips the source frontmatter", async () => {
    await guide("install.md", {
      slug: "installation",
      group: "start",
      order: 2,
      title: '"Install phux: every platform"',
      description: "Install, update and remove phux.",
    }, "# Install\n\nOne command.\n\n## Channels\n\nText.\n");
    const { entries, excluded } = await discover(state.docs);
    expect(excluded).toEqual([]);
    expect(entries).toEqual([{
      repoPath: "docs/install.md",
      abs: join(state.docs, "install.md"),
      slug: "installation",
      group: "start",
      order: 2,
      title: "Install phux: every platform",
      description: "Install, update and remove phux.",
    }]);
    const { out } = await writeSite();
    const page = await readFile(join(out, "installation.md"), "utf8");
    expect(page).toContain('title: "Install phux: every platform"');
    expect(page).toContain('summary: "One command."');
    expect(page).toContain('description: "Install, update and remove phux."');
    expect(page).not.toContain("slug: installation");
    expect(page.split("---\n").at(-1)).toBe("## Channels\n\nText.\n");
  });

  test("defaults the slug to the basename and the title to the H1", async () => {
    await guide("keys.md", { group: "customize", order: 1 }, "# Keys\n\nBindings.\n");
    const { entries } = await discover(state.docs);
    expect(entries).toEqual([{ repoPath: "docs/keys.md", abs: join(state.docs, "keys.md"), slug: "keys", group: "customize", order: 1 }]);
  });

  test("the README publishes as the docs map", async () => {
    await guide("README.md", { slug: "docs", group: "start", order: 9 }, "# All docs\n\nEvery page.\n");
    const { out } = await writeSite();
    expect(await readFile(join(out, "docs.md"), "utf8")).toContain('sourcePath: "docs/README.md"');
  });

  test("orders pages within a group by order and groups in GROUPS order", async () => {
    await guide("internals.md", { group: "internals", order: 0 });
    await guide("third.md", { group: "customize", order: 2.5 });
    await guide("first.md", { group: "customize", order: -1 });
    await guide("second.md", { group: "customize", order: 1 });
    await guide("started.md", { group: "start", order: 3 });
    const { out } = await writeSite();
    expect((await metadata(out)).pages).toEqual([
      "---Start---", "overview", "started",
      "---Everyday---", "agent-waiting",
      "---Make it yours---", "first", "second", "third",
      "---Scripts and automation---", "pane-command", "arrange-panes", "terminal-mcp",
      "---Machines and access---", "tailscale",
      "---Work on phux---", "internals",
    ]);
  });

  test("the tmux how-to follows the agent and scripting guides in Scripts and automation", async () => {
    await guide("agent-quickstart.md", { group: "automate", order: 0 });
    await guide("scripting.md", { group: "automate", order: 1 });
    await guide("agents.md", { group: "automate", order: 2 });
    const { out } = await writeSite();
    const pages: string[] = (await metadata(out)).pages;
    const automate = pages.slice(pages.indexOf("---Scripts and automation---") + 1, pages.indexOf("---Machines and access---"));
    expect(automate).toEqual(["agent-quickstart", "scripting", "pane-command", "arrange-panes", "agents", "terminal-mcp"]);
  });

  test("long titles get a short sidebar label; the title stays", async () => {
    await guide("plugins.md", { group: "build", order: 1, title: '"Plugin API: build extensions for the phux terminal multiplexer"' });
    await guide("tour.md", { group: "start", order: 1, title: '"A long tour of everything phux can do for you"', nav: '"Tour"' });
    const { out } = await writeSite();
    const plugins = await readFile(join(out, "plugins.md"), "utf8");
    expect(plugins).toContain('title: "Plugin API: build extensions for the phux terminal multiplexer"\nnav: "Plugin API"\n');
    expect(await readFile(join(out, "tour.md"), "utf8")).toContain('nav: "Tour"\n');
    expect(await readFile(join(out, "terminal-mcp.md"), "utf8")).toContain('nav: "MCP for agents"\n');
    const tree = docsSource([{ path: "plugins.md", data: { title: "Plugin API: build extensions", nav: "Plugin API" } }], []).getPageTree();
    expect(tree.children[0]).toMatchObject({ type: "page", name: "Plugin API", url: "/plugins" });
  });

  test("a long title with no short label is cut to fit, so it cannot fail the deploy", async () => {
    await guide("lua.md", { group: "customize", order: 8, title: '"Lua: run Rex configuration, plugins, and scripts on phux"' });
    await guide("extension-platform.md", { group: "internals", order: 0.65, title: '"Extension platform materialization"' });
    await guide("short.md", { group: "customize", order: 9, title: '"Themes"' });
    const { out } = await writeSite();
    expect(await readFile(join(out, "lua.md"), "utf8")).toContain('title: "Lua: run Rex configuration, plugins, and scripts on phux"\nnav: "Lua"\n');
    expect(await readFile(join(out, "extension-platform.md"), "utf8")).toContain('nav: "Extension platform"\n');
    expect(await readFile(join(out, "short.md"), "utf8")).not.toContain("\nnav:");
  });

  test("fitLabel keeps whole words and drops a dangling joiner", () => {
    expect(fitLabel("Split, swap, and move tmux-style panes from a script")).toBe("Split, swap, and move tmux-style");
    expect(fitLabel("Running many coding agents on one machine with phux")).toBe("Running many coding agents");
    expect(fitLabel("Watch agents, approve requests, and ship work, fast")).toBe("Watch agents, approve requests");
    expect(fitLabel(`${"x".repeat(40)} tail`)).toBe("x".repeat(NAV_LABEL_LIMIT));
    expect(fitLabel(": a title that starts with a colon and runs long")).toBe(": a title that starts with");
    for (const label of ["Lua: run Rex configuration, plugins, and scripts on phux", "Extension platform materialization"]) {
      expect(fitLabel(label).length).toBeLessThanOrEqual(NAV_LABEL_LIMIT);
    }
  });

  test("/performance follows the comparison and becomes a sidebar page", async () => {
    await guide("compare.md", { group: "start", order: 4 });
    const { out } = await writeSite();
    expect(await readFile(join(out, "compare.md"), "utf8")).toContain('nav: "Compare phux"\n');
    const pages: string[] = (await metadata(out)).pages;
    expect(pages.slice(pages.indexOf("compare"), pages.indexOf("compare") + 2)).toEqual(["compare", "[Performance](/performance)"]);
    const tree = docsSource(
      [{ path: "compare.md", data: { title: "Compare" } }],
      [{ path: "meta.json", data: { pages: ["compare", "[Performance](/performance)"] } }],
    ).getPageTree();
    expect(tree.children.map((node) => [node.type, node.name, "url" in node ? node.url : ""])).toEqual([
      ["page", "Compare", "/compare"],
      ["page", "Performance", "/performance"],
    ]);
  });

  test("every sidebar label the site sets fits the column", async () => {
    for (const label of Object.values(NAV_LABELS)) expect(label.length).toBeLessThanOrEqual(NAV_LABEL_LIMIT);
    for (const page of await loadSitePages()) {
      expect((page.nav ?? page.title).length).toBeLessThanOrEqual(NAV_LABEL_LIMIT);
    }
  });

  test("publish: false excludes the page and strips links to it, keeping the label", async () => {
    await guide("substrate.md", { publish: false }, "# Internal\n\nKeep off the site.\n");
    await guide(
      "architecture.md",
      { group: "internals", order: 0 },
      "# Architecture\n\nA public summary.\n\n## Detail\n\nSee the [record](./substrate.md#cut) and [remote](./remote.md).\n\n[hidden]: ./substrate.md\n",
    );
    await guide("remote.md", { group: "connect", order: 0 });
    const { entries, excluded, unpublished } = await discover(state.docs);
    expect(entries.map(({ slug }) => slug)).not.toContain("substrate");
    expect(excluded).toEqual(["docs/substrate.md (publish:false)"]);
    expect([...unpublished]).toEqual(["docs/substrate.md"]);
    const { out, result } = await writeSite();
    expect(result.failed).toEqual([]);
    const architecture = await readFile(join(out, "architecture.md"), "utf8");
    expect(architecture).toContain("See the record and [remote](/remote).");
    expect(architecture).not.toMatch(/substrate\.md|\/substrate/);
    expect(await readdir(out)).not.toContain("substrate.md");
    expect(JSON.stringify(await metadata(out))).not.toContain("substrate");
  });

  test("draft and scratch stability exclude a page even without a group", async () => {
    await source("clients.md", "---\nstability: draft\n---\n# Clients");
    await source("future-guide.md", "---\nstability: Scratch\n---\n# Future");
    const { entries, excluded, unpublished } = await discover(state.docs);
    expect(entries).toEqual([]);
    expect(excluded.sort()).toEqual(["docs/clients.md (stability:draft)", "docs/future-guide.md (stability:Scratch)"]);
    expect([...unpublished].sort()).toEqual(["docs/clients.md", "docs/future-guide.md"]);
  });

  test("a flat page without a group or publish: false fails, naming the file", async () => {
    await source("future-guide.md");
    await expect(discover(state.docs)).rejects.toThrow("docs/future-guide.md: frontmatter needs `group` and `order`, or `publish: false`");
  });

  test("an unknown group fails", async () => {
    await guide("future-guide.md", { group: "misc", order: 1 });
    await expect(discover(state.docs)).rejects.toThrow('docs/future-guide.md: unknown group "misc"; use one of start, agents, everyday, more, customize, automate, connect, help, build, internals');
  });

  test("the reference group belongs to the generated section", async () => {
    await guide("future-guide.md", { group: "reference", order: 1 });
    await expect(discover(state.docs)).rejects.toThrow('docs/future-guide.md: unknown group "reference"');
  });

  test("a missing or non-numeric order fails", async () => {
    await guide("future-guide.md", { group: "start", order: "soon" });
    await expect(discover(state.docs)).rejects.toThrow('docs/future-guide.md: order must be a number, got "soon"');
    await guide("future-guide.md", { group: "start" });
    await expect(discover(state.docs)).rejects.toThrow('docs/future-guide.md: order must be a number, got ""');
  });

  test("two pages claiming one slug fail", async () => {
    await guide("install.md", { slug: "installation", group: "start", order: 2 });
    await guide("setup.md", { slug: "installation", group: "start", order: 3 });
    await expect(discover(state.docs)).rejects.toThrow("duplicate slug installation: docs/install.md and docs/setup.md");
  });

  test("ignores the historical archive below docs/", async () => {
    await guide("README.md", { slug: "docs", group: "start", order: 9 });
    await source("adr/README.md");
    await source("adr/old-decision.md");
    const { entries } = await discover(state.docs);
    expect(entries.map(({ slug }) => slug)).toEqual(["docs"]);
  });
});

describe("reference section discovery", () => {
  test("orders public section pages using all nav-order aliases, then basename", async () => {
    await source("reference/README.md");
    await source("reference/Beta.md", "---\nnav-order: -2\n---\n# Beta");
    await source("reference/Alpha.md", "---\nnav_order: 0\n---\n# Alpha");
    await source("reference/Delta.md", "---\nnavOrder: 0\n---\n# Delta");
    await source("reference/nested/Child.md", "---\nnavOrder: 2\n---\n# Child");
    await source("reference/nested/README.md");
    await source("reference/Zeta.md", "---\nnav-order: nope\nnav_order: -3\n---\n# Zeta");
    await source("reference/Aardvark.md");
    await source("reference/hidden.md", "---\nstability: DRAFT\nnav-order: -10\n---\n# Hidden");
    const { entries, excluded } = await discover(state.docs);
    expect(entries.filter(({ order }) => order > 0).sort((a, b) => a.order - b.order).map(({ slug }) => slug)).toEqual([
      "reference/beta", "reference/alpha", "reference/delta", "reference/nested/child", "reference/aardvark", "reference/zeta",
    ]);
    expect(entries.filter(({ order }) => order === 0).map(({ slug }) => slug).sort()).toEqual(["reference", "reference/nested"]);
    expect(excluded).toEqual(["docs/reference/hidden.md (stability:DRAFT)"]);
  });

  test("rejects colliding directory-index and page routes rather than overwriting", async () => {
    await source("reference/nested.md");
    await source("reference/nested/README.md");
    await expect(discover(state.docs)).rejects.toThrow("duplicate slug reference/nested");
  });
});
