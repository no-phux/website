import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { unified } from "@astrojs/markdown-remark";
import {
  rehypeCode,
  remarkCodeTab,
  remarkHeading,
  remarkNpm,
} from "fumadocs-core/mdx-plugins";
import { buildSearchIndex } from "./scripts/build-search.mjs";
import { docsRedirects } from "./host/docs-redirects.ts";
import { isConnectPath, isDocsPath, isEmbedPath, isVgpuConceptPath } from "./host/routes.ts";
import { publishLlmsTxt } from "./scripts/publish-llms.ts";
import { splitDocsSitemap } from "./scripts/split-sitemaps.ts";
import { pageLastmods } from "./scripts/sitemap-lastmod.ts";
import { wgslVitePlugin } from "@vgpu/wgsl/loader-vite";
import { phuxSyntaxTheme } from "./src/features/docs/syntax-theme.ts";

const siteRoot = fileURLToPath(new URL(".", import.meta.url));
const lastmods = pageLastmods(siteRoot);

// The docs pages render with the Fumadocs markdown pipeline: anchored headings
// (for the TOC), npm-install tabs, and Shiki-highlighted code.
// sync-docs runs first; old comparison URLs land on /compare once the phux
// checkout publishes it, and on the nearest live page until then.
const compare = existsSync(fileURLToPath(new URL("./src/content/docs/_synced/compare.md", import.meta.url)))
  ? "/compare"
  : null;

const remarkPlugins = [remarkHeading, remarkCodeTab, remarkNpm];
// Code colours are the brand syntax roles in both modes (src/features/docs/syntax-theme.ts).
const rehypePlugins = [[rehypeCode, { themes: { light: phuxSyntaxTheme, dark: phuxSyntaxTheme } }]];

// Tables keep their semantics, while the wrapper provides keyboard scrolling
// and an announced region on narrow screens.
function rehypeAccessibleTables() {
  return (tree) => {
    function visit(node) {
      if (!node.children) return;
      node.children = node.children.map((child) => {
        if (child.type === "element" && child.tagName === "table") {
          return {
            type: "element",
            tagName: "div",
            properties: {
              className: ["table-region"],
              role: "region",
              tabIndex: 0,
              ariaLabel: "Scrollable data table",
            },
            children: [child],
          };
        }
        visit(child);
        return child;
      });
    }
    visit(tree);
  };
}

rehypePlugins.push(rehypeAccessibleTables);

// The docs' own pictures state their size, so the page doesn't move as they
// load; those after the first wait until they are near the screen.
function rehypeImageSizes() {
  return async (tree) => {
    const images = [];
    (function visit(node) {
      if (node.type === "element" && node.tagName === "img") images.push(node);
      node.children?.forEach(visit);
    })(tree);
    await Promise.all(images.map(async (image, index) => {
      const src = String(image.properties.src ?? "");
      if (index > 0) image.properties.loading = "lazy";
      image.properties.decoding = "async";
      if (!src.startsWith("/docs-assets/")) return;
      const { width, height } = await sharp(fileURLToPath(new URL(`./public${src}`, import.meta.url))).metadata();
      image.properties.width = width;
      image.properties.height = height;
    }));
  };
}

rehypePlugins.push(rehypeImageSizes);

// "All docs" lists each page as `[Title](/page): what it is for`. On the
// shelf the two sit on their own lines (src/features/docs/reader/styles/shelf.css).
function rehypeShelf() {
  return (tree, file) => {
    if (file.data.astro?.frontmatter?.sourcePath !== "docs/README.md") return;
    (function visit(node) {
      if (node.type === "element" && node.tagName === "li") {
        const [link, colon, ...rest] = node.children;
        if (link?.tagName !== "a" || colon?.type !== "text" || !colon.value.startsWith(": ")) return;
        const text = colon.value.slice(2);
        node.children = [link, {
          type: "element", tagName: "span", properties: {},
          children: [{ type: "text", value: /^(?:phux|macOS)\b/.test(text) ? text : text.charAt(0).toUpperCase() + text.slice(1) }, ...rest],
        }];
        return;
      }
      node.children?.forEach(visit);
    })(tree);
  };
}

rehypePlugins.push(rehypeShelf);

// Emits the static search index into dist/api/search.json after every build so
// the site deploys fully static (see scripts/build-search.mjs).
const searchIndex = () => ({
  name: "phux-static-search",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      await buildSearchIndex(fileURLToPath(dir));
    },
  },
});

export default defineConfig({
  devToolbar: { enabled: false },
  site: "https://phux.sh",
  // Match the wire/phall.io house style: bare, no-trailing-slash canonical paths.
  trailingSlash: "never",
  build: { format: "file" },
  // The phux docs were flattened in 2026-10; keep the old public URLs
  // landing somewhere sensible. ADR deep links are not redirected; the
  // archive is the pre-reset tree on GitHub. The same map drives the
  // worker's `<path>.md` aliases (host/docs-redirects.ts).
  redirects: docsRedirects(compare !== null),
  // Effect UI islands live beside their features (src/features,
  // EFFECT_UI.md); there is no React integration. Host split (phux.sh vs
  // docs.phux.sh) is the site worker in host/index.ts.
  integrations: [
    mdx({ extendMarkdownConfig: true, syntaxHighlight: false }),
    sitemap({
      // Markdown twins are alternates of the HTML routes, and /_design is a noindex
      // token specimen. Do not list them.
      filter: (page) => !new URL(page).pathname.endsWith(".md") && new URL(page).pathname !== "/_design" && !isEmbedPath(new URL(page).pathname) && !isVgpuConceptPath(new URL(page).pathname) && !isConnectPath(new URL(page).pathname),
      serialize(item) {
        const url = new URL(item.url);
        const docs = isDocsPath(url.pathname);
        if (docs) {
          url.hostname = "docs.phux.sh";
          item.url = url.href;
        }
        const lastmod = lastmods.get(url.pathname);
        if (lastmod) item.lastmod = lastmod;
        else delete item.lastmod;
        return item;
      },
    }),
    {
      name: "phux-host-sitemaps",
      hooks: {
        "astro:build:done": async ({ dir }) => {
          const out = fileURLToPath(dir);
          await splitDocsSitemap(out);
          await publishLlmsTxt(out);
        },
      },
    },
    searchIndex(),
  ],
  markdown: {
    processor: unified({
      syntaxHighlight: false,
      remarkPlugins,
      rehypePlugins,
    }),
  },
  vite: {
    plugins: [tailwindcss(), wgslVitePlugin()],
    server: {
      proxy: { "/__scene": { target: "http://127.0.0.1:4399", rewrite: (path) => path.replace(/^\/__scene/, "") } },
    },
    // The phux-web client ships a .wasm asset (the wire client + embedded
    // libghostty-vt engine); keep it un-inlined so it streams.
    assetsInclude: ["**/*.wasm"],
  },
});
