import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

// The site is entirely Effect UI (EFFECT_UI.md). This pins it: no React
// package, no JSX source, no Astro framework directive, no React import.
const root = resolve(import.meta.dir, "..");
const FORBIDDEN_PACKAGES = ["react", "react-dom", "@types/react", "@types/react-dom", "@astrojs/react", "fumadocs-ui"];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : files(path);
    return [path];
  });
}

const sources = [...files(join(root, "src")), ...files(join(root, "scripts"))]
  .filter((path) => !path.endsWith("no-react.test.ts"));

describe("no React", () => {
  test("package.json declares no React package", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const declared = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
    expect(declared.filter((name) => FORBIDDEN_PACKAGES.includes(name))).toEqual([]);
  });

  test("astro.config.mjs and tsconfig.json carry no React integration or JSX setting", () => {
    expect(readFileSync(join(root, "astro.config.mjs"), "utf8")).not.toMatch(/@astrojs\/react|\breact\(\)/);
    expect(readFileSync(join(root, "tsconfig.json"), "utf8")).not.toMatch(/"jsx|react/);
  });

  test("no .tsx or .jsx source exists", () => {
    expect(sources.filter((path) => /\.[jt]sx$/.test(path)).map((path) => relative(root, path))).toEqual([]);
  });

  test("no source imports React or uses a client: directive", () => {
    const offenders = sources
      .filter((path) => /\.(astro|ts|mts|mjs|js)$/.test(path))
      .filter((path) => {
        const text = readFileSync(path, "utf8");
        return /from\s+["'](react|react-dom|@astrojs\/react|fumadocs-ui)(\/[^"']*)?["']|<\w[\w.]*\s[^>]*\bclient:(load|visible|idle|only|media)\b/.test(text);
      })
      .map((path) => relative(root, path));
    expect(offenders).toEqual([]);
  });
});
