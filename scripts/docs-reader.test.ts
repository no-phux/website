import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { HtmlServer } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { docsSource } from "../src/features/docs/docs-tree";
import { navGroups, neighbours, outline, readerGroups, samePath, tocFromHeadings, type TocItem } from "../src/features/docs/reader/nav";
import { DocsPageActions } from "../src/features/docs/reader/page-actions";
import { ApplyReadingTheme, DocsReader, FocusSearchInput, OpenSearchResult, ReadEnvironment, SearchDocs, searchEmptyText } from "../src/features/docs/reader/reader";
import { SECTIONS_PER_PAGE, rankPages, segments } from "../src/features/docs/reader/search";

const root = resolve(import.meta.dir, "..");

const tree = [
  { type: "separator", name: "Get started" },
  { type: "page", name: "Overview", url: "/overview" },
  { type: "page", name: "Configuration file", url: "/config" },
  { type: "separator", name: "Reference" },
  {
    type: "folder",
    name: "Reference",
    index: { type: "page", name: "CLI", url: "/reference" },
    children: [{ type: "page", name: "Actions", url: "/reference/actions" }],
  },
  { type: "separator", name: "Empty" },
] as const;

const toc: TocItem[] = [
  { depth: 2, title: "Layers", url: "#layers" },
  { depth: 3, title: "Rune", url: "#rune" },
  { depth: 4, title: "Deep", url: "#deep" },
];

describe("reader navigation", () => {
  test("separators become group labels, folders keep their index and children, empty groups go", () => {
    const groups = navGroups(tree);
    expect(groups.map((group) => group.label)).toEqual(["Get started", "Reference"]);
    expect(groups[0]!.nodes.map((node) => node.name)).toEqual(["Overview", "Configuration file"]);
    expect(groups[1]!.nodes[0]).toEqual({
      kind: "folder",
      name: "Reference",
      index: { name: "CLI", url: "/reference", external: false },
      children: [{ kind: "page", name: "Actions", url: "/reference/actions", external: false }],
    });
  });

  test("the sidebar shows the main path, and a shelf only to a reader on it", () => {
    const groups = navGroups([
      { type: "separator", name: "Start" },
      { type: "page", name: "Home", url: "/overview" },
      { type: "page", name: "Install", url: "/installation" },
      { type: "page", name: "All docs", url: "/docs" },
      { type: "separator", name: "Make it yours" },
      { type: "page", name: "Configuration", url: "/config" },
      { type: "page", name: "Themes", url: "/themes" },
      { type: "separator", name: "Everyday" },
      { type: "page", name: "Waiting", url: "/agent-waiting" },
      { type: "separator", name: "Work on phux" },
      { type: "page", name: "Architecture", url: "/architecture" },
    ]);
    const main = ["Start", "Everyday"];
    const shown = (path: string) => readerGroups(groups, path, main, "/docs").map((group) => [group.label, group.nodes.length]);
    expect(shown("/installation")).toEqual([["Start", 2], ["Everyday", 1]]);
    expect(shown("/docs")).toEqual([["Start", 2], ["Everyday", 1]]);
    expect(shown("/themes")).toEqual([["Start", 2], ["Make it yours", 2], ["Everyday", 1]]);
    const visible = (path: string) => readerGroups(groups, path, main, "/docs");
    const near = (path: string) => {
      const { previous, next } = neighbours(visible(path), path, main);
      return [previous?.url, next?.url];
    };
    expect(near("/installation")).toEqual(["/overview", "/agent-waiting"]);
    expect(near("/agent-waiting")).toEqual(["/installation", undefined]);
    expect(near("/themes")).toEqual(["/config", undefined]);
    expect(near("/docs")).toEqual([undefined, undefined]);
  });

  test("the outline keeps H3s while short, and only H2s for long references", () => {
    expect(outline(toc).map((item) => item.url)).toEqual(["#layers", "#rune"]);
    const long = Array.from({ length: 30 }, (_, index) => ({ depth: index % 2 ? 3 : 2, title: `${index}`, url: `#${index}` }));
    expect(outline(long).every((item) => item.depth === 2)).toBe(true);
  });

  test("headings become the TOC from H2 to H4; paths compare without a trailing slash", () => {
    const headings = [
      { depth: 1, slug: "title", text: "Title" },
      { depth: 2, slug: "a", text: "A" },
      { depth: 5, slug: "e", text: "E" },
    ];
    expect(tocFromHeadings(headings)).toEqual([{ depth: 2, title: "A", url: "#a" }]);
    expect(samePath("/config/", "/config")).toBe(true);
    expect(samePath("/config", "/configs")).toBe(false);
  });
});

describe("reader search", () => {
  test("page groups rank by title match and keep their headings", () => {
    const hits = [
      { type: "page", content: "Keys" },
      { type: "heading", content: "Config keys" },
      { type: "page", content: "<mark>Config</mark>uration file" },
      { type: "text", content: "config text" },
    ];
    expect(rankPages(hits, "config").map((hit) => hit.content)).toEqual([
      "<mark>Config</mark>uration file",
      "config text",
      "Keys",
      "Config keys",
    ]);
  });

  test("an exact title wins over spaces, hyphens and a plural s; shorter titles break ties", () => {
    const sections = (page: string, count: number) =>
      Array.from({ length: count }, (_, index) => ({ type: "heading", content: `${page} section ${index}` }));
    const hits = [
      { type: "page", content: "Configuration" },
      ...sections("Configuration", 8),
      { type: "page", content: "Default <mark>key</mark> bindings" },
      ...sections("Default", 4),
      { type: "page", content: "<mark>Key</mark> bindings" },
      ...sections("Keys", 2),
    ];
    const ranked = rankPages(hits, "keybindings").map((hit) => hit.content);
    expect(ranked[0]).toBe("<mark>Key</mark> bindings");
    const hooks = [
      { type: "page", content: "Hooks reference" },
      { type: "page", content: "Agents" },
      { type: "page", content: "<mark>Hooks</mark>" },
    ];
    expect(rankPages(hooks, "hook").map((hit) => hit.content)).toEqual(["<mark>Hooks</mark>", "Hooks reference", "Agents"]);
  });

  test("each page keeps its page hit and at most three sections", () => {
    const hits = [
      { type: "page", content: "Configuration" },
      ...Array.from({ length: 8 }, (_, index) => ({ type: "heading", content: `Section ${index}` })),
      { type: "page", content: "Themes" },
    ];
    const ranked = rankPages(hits, "zzz").map((hit) => hit.content);
    expect(SECTIONS_PER_PAGE).toBe(3);
    expect(ranked).toEqual(["Configuration", "Section 0", "Section 1", "Section 2", "Themes"]);
  });

  test("a failed search shows only its alert, never also 'No results found'", () => {
    expect(searchEmptyText("hooks", "error", 0)).toBe("");
    expect(searchEmptyText("", "ready", 0)).toBe("");
    expect(searchEmptyText("hooks", "loading", 0)).toBe("Searching…");
    expect(searchEmptyText("hooks", "ready", 0)).toBe("No results found");
  });

  test("highlights, code, keys and bold become segments; markup and links keep their text", () => {
    expect(segments("Run `phux` to <mark>detach</mark> with <kbd>C-a</kbd> and [docs](/x) **now**")).toEqual([
      { text: "Run ", mark: false, code: false, strong: false },
      { text: "phux", mark: false, code: true, strong: false },
      { text: " to ", mark: false, code: false, strong: false },
      { text: "detach", mark: true, code: false, strong: false },
      { text: " with ", mark: false, code: false, strong: false },
      { text: "C-a", mark: false, code: true, strong: false },
      { text: " and docs ", mark: false, code: false, strong: false },
      { text: "now", mark: false, code: false, strong: true },
    ]);
  });

  test("angle-bracket placeholders stay; only real inline tags go", () => {
    const text = (content: string) => segments(content).map((segment) => segment.text).join("");
    expect(text("Each `[[hooks.<event>]]` entry; `hooks.<event>[<index>]` and **the first <mark>match</mark> wins**")).toBe(
      "Each [[hooks.<event>]] entry; hooks.<event>[<index>] and the first match wins",
    );
    expect(text('Pass <id> or <name>, see <a href="/x">the <em>guide</em></a><br/>')).toBe("Pass <id> or <name>, see the guide");
    expect(segments("**bold <mark>hit</mark> run**").map((segment) => [segment.text, segment.mark, segment.strong])).toEqual([
      ["bold ", false, true],
      ["hit", true, true],
      [" run", false, true],
    ]);
  });
});

const readerStubs = Layer.mergeAll(
  ReadEnvironment.toLayer(() => Effect.never),
  SearchDocs.toLayer(() => Effect.never),
  OpenSearchResult.toLayer(() => Effect.void),
  FocusSearchInput.toLayer(() => Effect.void),
  ApplyReadingTheme.toLayer(() => Effect.void),
);

describe("reader server render", () => {
  test("the chrome reads and navigates without JavaScript", async () => {
    const props = {
      groups: navGroups(tree),
      pathname: "/config",
      outline: outline(toc),
      anchors: toc.map((item) => item.url.slice(1)),
      github: "https://github.com/no-phux/phux",
      siteUrl: "https://phux.sh",
      domain: "phux.sh",
    };
    const { html } = await Effect.runPromise(HtmlServer.renderToHtml(DocsReader, props).pipe(Effect.provide(readerStubs)));
    expect(html).toMatch(/<a class="reader-nav-link" href="\/config" aria-current="page"/);
    expect(html).toContain('aria-label="On this page"');
    expect(html).toContain('href="#rune"');
    expect(html).not.toContain('href="#deep"');
    // Both search buttons and the menu button are dialog triggers the layout also hears.
    expect(html.match(/ data-docs-search[ >]/g)?.length).toBe(2);
    expect(html).toMatch(/ data-docs-menu[ >]/);
    expect(html).toContain('aria-label="Reading theme"');
    // Dialogs render nothing until they open.
    expect(html).not.toContain("Close navigation");
  });

  test("page actions link to the Markdown and source before hydration", async () => {
    const { html } = await Effect.runPromise(
      HtmlServer.renderToHtml(DocsPageActions, { markdownUrl: "/config.md", sourceUrl: "https://github.com/x" }),
    );
    expect(html).toContain('href="/config.md"');
    expect(html).toMatch(/<button\b(?=[^>]*\baria-label="Copy page for agent")(?=[^>]*\bdisabled\b)[^>]*>/);
    expect(html).toContain('role="status"');
  });

  test("no React or fumadocs-ui remains in the documentation reader", () => {
    for (const file of ["src/features/docs/reader/Reader.astro", "src/features/docs/reader/layout.astro", "src/pages/[...slug].astro", "src/pages/overview.astro", "src/pages/performance.astro"]) {
      const source = readFileSync(resolve(root, file), "utf8");
      expect(source).not.toMatch(/client:(load|visible|idle|only)|from "react|fumadocs-ui|\.tsx"/);
    }
  });
});

describe("docs page tree", () => {
  const page = (path: string, title: string) => ({ path, data: { title } });
  const source = docsSource(
    [
      page("overview.md", "Overview"),
      page("config.md", "Configuration file"),
      page("hidden.md", "Hidden"),
      page("zeta.md", "Zeta"),
      page("alpha.md", "Alpha"),
      page("reference/index.md", "All reference"),
      page("reference/cli.md", "Command line"),
      page("guides/index.md", "Guides"),
      page("guides/tmux.md", "From tmux"),
    ],
    [
      { path: "meta.json", data: { pages: ["---Start---", "overview", "config", "---Reference---", "...reference", "guides", "---More---", "...", "!hidden"] } },
      { path: "reference/meta.json", data: { title: "Reference", pages: ["index", "cli"] } },
    ],
  );

  test("separators, extracted folders, folders, and the rest by name", () => {
    const tree = source.getPageTree();
    const shape = (nodes: ReadonlyArray<any>): unknown[] =>
      nodes.map((node) =>
        node.type === "folder"
          ? { folder: node.name, index: node.index?.url, children: shape(node.children) }
          : node.type === "separator" ? `--${node.name}` : node.url,
      );
    expect(tree.name).toBe("Docs");
    expect(shape(tree.children)).toEqual([
      "--Start", "/overview", "/config",
      "--Reference", "/reference", "/reference/cli",
      { folder: "Guides", index: "/guides", children: ["/guides/tmux"] },
      "--More", "/alpha", "/zeta",
    ]);
  });

  test("every page has its URL and slugs, listed in the tree or not", () => {
    expect(source.getPages().map((entry) => entry.url)).toContain("/hidden");
    expect(source.getPage(["reference"])?.data.title).toBe("All reference");
    expect(source.getPage(["guides", "tmux"])?.slugs).toEqual(["guides", "tmux"]);
  });
});
