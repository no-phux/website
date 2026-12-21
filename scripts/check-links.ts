#!/usr/bin/env bun
/**
 * check-links.ts — verify every internal href/src in the built site resolves.
 *
 * Walks every .html under dist/, extracts internal URLs, and checks each maps onto a
 * file in dist (build.format "file": /wire/l1 -> dist/wire/l1.html). Exits 1
 * with a report when anything would 404. Run after `bun run build`.
 */
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const DIST = resolve(import.meta.dir, "../dist");
const SITE_ORIGIN = "https://phux.sh";
const DOCS_ORIGIN = "https://docs.phux.sh";

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const abs = join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(abs)));
    else if (ent.name.endsWith(".html")) out.push(abs);
  }
  return out;
}

/** Does an internal path (no hash/query) exist in dist? */
function resolves(path: string): boolean {
  // host/index.ts serves these dynamic routes, not dist files.
  if (path === "/mcp" || path === "/download/desktop" || path === "/download/rune" || path === "/download/rune/linux-x86_64" || path === "/download/rune/linux-aarch64" || path === "/download/ios" || path === "/search.json") return true;
  if (path === "/") return existsSync(join(DIST, "index.html"));
  const clean = path.replace(/\/+$/, "");
  return (
    existsSync(join(DIST, clean)) || // asset or already-extensioned file
    existsSync(join(DIST, `${clean}.html`)) || // build.format "file" page
    existsSync(join(DIST, clean, "index.html"))
  );
}

// The worker serves dist/404.html for every miss (assets.notFoundHandling "404-page").
if (!existsSync(join(DIST, "404.html"))) {
  console.error("check-links: dist/404.html is missing; misses would serve an empty 404");
  process.exit(1);
}

const files = await walk(DIST);
const broken: { file: string; href: string }[] = [];
const seen = new Set<string>();
const glued: { file: string; context: string }[] = [];
const blobImages: { file: string; src: string }[] = [];

/**
 * Text that runs straight into an inline element ("request<code>…", "on<a …>")
 * lost the space Astro trims at a source line break: write `{" "}`. A `..`
 * range between two code spans (`color0</code>..<code>color15`) is meant, and
 * so is a comma in an argument list (`(<code>x</code>,<code>y</code>)`).
 */
function gluedInline(html: string): string[] {
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
  const found: string[] = [];
  for (const match of text.matchAll(/[a-z,.;:]<(?:a|button|code|strong|em|kbd)[ >]/g)) {
    const at = match.index;
    if (text.slice(at - 1, at + 1) === "..") continue;
    if (text.slice(at - 7, at + 1) === "</code>,") continue;
    found.push(text.slice(Math.max(0, at - 30), at + 30));
  }
  return found;
}

for (const file of files) {
  const html = await readFile(file, "utf8");
  for (const context of gluedInline(html)) glued.push({ file: file.slice(DIST.length), context });
  // A GitHub blob URL is an HTML page, which browsers refuse as an image.
  for (const m of html.matchAll(/<img\b[^>]*\ssrc="(https:\/\/github\.com\/[^"]+\/blob\/[^"]+)"/g)) {
    blobImages.push({ file: file.slice(DIST.length), src: m[1]! });
  }
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = m[1];
    if (/^(mailto:|#|data:|\/\/)/.test(href)) continue;
    let path = href.split(/[?#]/)[0];
    if (href.startsWith(DOCS_ORIGIN) || href.startsWith(SITE_ORIGIN)) {
      path = path.replace(DOCS_ORIGIN, "").replace(SITE_ORIGIN, "") || "/";
    } else if (/^https?:/.test(href)) {
      continue;
    }
    if (!path.startsWith("/")) continue; // no relative links emitted; skip if any
    const key = path;
    if (seen.has(`${key}|ok`)) continue;
    if (resolves(path)) {
      seen.add(`${key}|ok`);
    } else {
      broken.push({ file: file.slice(DIST.length), href });
    }
  }
}

if (glued.length) {
  console.error(`check-links: ${glued.length} inline element(s) glued to the word before:`);
  for (const g of glued) console.error(`  ${g.file}: ${g.context}`);
}
if (blobImages.length) {
  console.error(`check-links: ${blobImages.length} image(s) served from a GitHub blob page:`);
  for (const b of blobImages) console.error(`  ${b.file} -> ${b.src}`);
}
if (glued.length || blobImages.length) process.exit(1);

if (broken.length) {
  console.error(`check-links: ${broken.length} broken internal link(s):`);
  for (const b of broken) console.error(`  ${b.file} -> ${b.href}`);
  process.exit(1);
}
console.log(`check-links: ${files.length} page(s), all internal links resolve`);
