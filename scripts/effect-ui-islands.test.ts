import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { HtmlHydrate, HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { SiteNav } from "../src/features/navigation/site-nav";
import { islandOptions, renderClientOnly, renderIsland } from "../src/ui/render";

const root = resolve(import.meta.dir, "..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "vendor" ? [] : sources(path);
    return /\.(ts|astro)$/.test(entry.name) ? [path] : [];
  });
}

const props = { links: [{ href: "/", label: "Home", current: true, external: false }] };

describe("island registry", () => {
  test("every rendered island has exactly one entry under its feature", () => {
    const entries = sources(join(root, "src/features"))
      .flatMap((file) => /^([A-Za-z0-9]+)\.island\.ts$/.exec(basename(file))?.[1] ?? []);
    const uniqueEntries = new Set(entries);
    expect(uniqueEntries.size).toBe(entries.length);
    const named = sources(join(root, "src")).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/render(?:Island|ClientOnly)\(\s*"([^"]+)"/g)].map((match) => ({
        file: relative(root, file),
        name: match[1]!,
      })),
    );
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter(({ name }) => !uniqueEntries.has(name))).toEqual([]);
    expect(uniqueEntries).toEqual(new Set(named.map(({ name }) => name)));
  });

  test("an island entry is the only thing that loads its component in the browser", () => {
    const client = readFileSync(join(root, "src/ui/client.ts"), "utf8") + readFileSync(join(root, "src/ui/island-loader.ts"), "utf8");
    expect(client).not.toMatch(/from "effect"|from "@effect\//);
    expect(client).not.toMatch(/import\([^)]*\.island/);
  });
});

describe("island renders", () => {
  test("a server-rendered island names its entry and load, followed by its state", async () => {
    const html = await renderIsland("SiteNav", HtmlServer.renderToHtml(SiteNav, props, islandOptions("SiteNav")), { load: "visible" });
    expect(html).toStartWith('<div data-fluid data-fluid-island="SiteNav" data-fluid-load="visible">');
    expect(html).toContain('</div><script type="application/json" data-fluid-state>');
    expect(html).toContain('href="/"');
  });

  test("eager is the default and writes no load attribute", async () => {
    const html = await renderIsland("SiteNav", HtmlServer.renderToHtml(SiteNav, props, islandOptions("SiteNav")));
    expect(html).not.toContain("data-fluid-load");
  });

  test("a client-only island carries its fallback and props the browser decodes", async () => {
    const html = renderClientOnly("SiteNav", SiteNav, props, { load: "idle", inline: true, fallback: "<b>loading</b>" });
    expect(html).toStartWith('<span data-fluid data-fluid-island="SiteNav" data-fluid-load="idle" data-fluid-client-only><b>loading</b></span>');
    const state = JSON.parse(/data-fluid-state>(.*)<\/script>$/.exec(html)![1]!);
    expect(await Effect.runPromise(HtmlHydrate.decodeProps(SiteNav, state))).toEqual(props);
  });

  test("rejects a name with no possible entry file and an unknown load", async () => {
    expect(() => renderClientOnly("site-nav", SiteNav, props)).toThrow("PascalCase");
    expect(() => renderClientOnly("SiteNav", SiteNav, props, { load: "soon" as never })).toThrow('unknown load "soon"');
  });
});
