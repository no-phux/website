#!/usr/bin/env bun
/**
 * link-page.ts: the page behind a phux 2.0 share link, https://phux.sh/connect/2/.
 *
 *   bun scripts/link-page.ts update     take it from the newest published build of next or blood
 *   bun scripts/link-page.ts behind     fails when that one has another page than link-page.lock.json
 *   bun scripts/link-page.ts check DIR  DIR (public or dist) has exactly what link-page.lock.json names
 *
 * Nobody writes these files by hand. A published phux carries the page that its own
 * `phux web` gives out, and the page is taken from there: the release key signs the
 * checksum, the checksum names the archive, and the page is in the phux of that archive.
 */
import { createHash, createPublicKey, verify } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { linkHostAsset } from "../host/routes";

const ROOT = resolve(import.meta.dir, "..");
const LOCK = join(ROOT, "link-page.lock.json");
export const PLACE = "connect/2";
/** The channel blood ends in next: its last builds stay out, and next gets the newer ones. */
const RELEASES = ["next", "blood"].map((tag) => `https://api.github.com/repos/no-phux/phux/releases/tags/${tag}`);
const ARCHIVE = /^phux-(?:next|blood)\.([0-9a-f]{40})-x86_64-unknown-linux-gnu\.tar\.gz$/;

/** RELEASE_KEYS of phux, crates/phux-client-runtime/src/release/signature.rs. */
export const RELEASE_KEYS = [
  "RWTJVmT0UFkQn2Zw1mG2cIcm5O/9kLuffefLpHw3vwhWAxgn/gcsoxiX",
  "RWRq3CeWWTfkuYUoONcL0LsC/L3BYav/SIeHRPDMauxHAZnrUd+UoYU1",
];

/** Without one of these there is no page. It may bring more, such as its fonts and their licences. */
const NEEDED = ["index.html", "phux.css", "phux.js", "phux.wasm"];

export interface Lock {
  /** The commit of phux that the archive was built from. */
  commit: string;
  archive: string;
  sha256: string;
  files: Record<string, string>;
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Whether one of KEYS made this minisign signature over MESSAGE, and over its own comment. */
export function isSigned(message: Uint8Array, minisig: string, keys = RELEASE_KEYS): boolean {
  const [, first = "", comment = "", second = ""] = minisig.split("\n");
  const signature = Buffer.from(first, "base64");
  const ofAll = Buffer.from(second, "base64");
  const trusted = "trusted comment: ";
  if (signature.length !== 74 || ofAll.length !== 64 || !comment.startsWith(trusted)) return false;
  // "ED": over the BLAKE2b of the message. phux takes no other kind either.
  if (signature.toString("latin1", 0, 2) !== "ED") return false;
  const known = keys.map((key) => Buffer.from(key, "base64")).find((key) => key.subarray(2, 10).equals(signature.subarray(2, 10)));
  if (!known) return false;
  const key = createPublicKey({
    key: { kty: "OKP", crv: "Ed25519", x: known.subarray(10).toString("base64url") },
    format: "jwk",
  });
  const made = signature.subarray(10);
  const said = Buffer.concat([made, Buffer.from(comment.slice(trusted.length))]);
  return verify(null, createHash("blake2b512").update(message).digest(), key, made) && verify(null, said, key, ofAll);
}

/** The checksum that a signed `.sha256` file gives for ARCHIVE. */
export function signedSum(sums: Uint8Array, minisig: string, archive: string, keys = RELEASE_KEYS): string {
  if (!isSigned(sums, minisig, keys)) throw new Error(`the checksum of ${archive} has no signature of a release key`);
  const [sum = "", name] = Buffer.from(sums).toString().trim().split(/\s+\*?/);
  if (name !== archive || !/^[0-9a-f]{64}$/.test(sum)) throw new Error(`the signed checksum is not one of ${archive}`);
  return sum;
}

const MARK = Buffer.from("phux carries its web page here:\n");

/** The page in a phux: a mark, 8 bytes that change with it, its length, the length of its place, then the place. */
export function pageIn(phux: Buffer): Buffer {
  const at = phux.indexOf(MARK);
  if (at < 0 || phux.includes(MARK, at + 1)) throw new Error("this phux has no one place for a page");
  const start = at + MARK.length + 24;
  if (start > phux.length) throw new Error("the page in this phux is cut short");
  const [length, room] = [Number(phux.readBigUInt64LE(start - 16)), Number(phux.readBigUInt64LE(start - 8))];
  if (length === 0 || length > room || start + room > phux.length) throw new Error("the page in this phux is cut short");
  return phux.subarray(start, start + length);
}

/** Its files: a line `NAME LENGTH` for each, an empty line, then all of them in that order. */
export function filesOf(page: Buffer): Map<string, Buffer> {
  const end = page.indexOf("\n\n");
  let at = end + 2;
  const files = new Map<string, Buffer>();
  for (const line of page.toString("utf8", 0, end).split("\n")) {
    const [name = "", size] = line.split(" ");
    files.set(name, page.subarray(at, (at += Number(size))));
  }
  if (end < 0 || at !== page.length) throw new Error("the page's files do not add up");
  return files;
}

/** The files as this site gives them out: unpacked, since Cloudflare compresses them itself. */
export function unpacked(files: Map<string, Buffer>): Map<string, Uint8Array> {
  const page = new Map<string, Uint8Array>();
  for (const [from, bytes] of files) {
    const name = from.replace(/\.gz$/, "");
    // Only what the page's own host gives out, and nothing that leads out of its directory.
    if (name !== "index.html" && (name === "" || !linkHostAsset(`/${name}`))) throw new Error(`the page has a file named ${from}`);
    if (page.has(name)) throw new Error(`the page has ${name} twice`);
    page.set(name, name === from ? bytes : gunzipSync(bytes));
  }
  for (const name of NEEDED) if (!page.has(name)) throw new Error(`the page has no ${name}`);
  return page;
}

/** What is wrong with the page in DIRECTORY, one line for each file. */
export function problems(directory: string, lock: Lock): string[] {
  const there = new Set(readdirSync(directory));
  const wrong = Object.entries(lock.files).flatMap(([name, sum]) => {
    if (!there.delete(name)) return [`${name} is missing`];
    return sha256(readFileSync(join(directory, name))) === sum ? [] : [`${name} is not the published one`];
  });
  return [...wrong, ...[...there].map((name) => `${name} is not of the page`)];
}

export const readLock = () => JSON.parse(readFileSync(LOCK, "utf8")) as Lock;

async function fetched(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

export interface Asset {
  name: string;
  created_at: string;
  browser_download_url: string;
}

/** The archives of phux for Linux among ASSETS, newest first. */
export const archivesOf = (assets: Asset[]): Asset[] =>
  assets.filter(({ name }) => ARCHIVE.test(name)).sort((a, b) => b.created_at.localeCompare(a.created_at));

/** The phux in a published archive, whose signed checksum it has to match, and that checksum. */
async function phuxOf({ name, browser_download_url: url }: Asset): Promise<{ phux: Buffer; sum: string }> {
  const [archive, sums, minisig] = await Promise.all([fetched(url), fetched(`${url}.sha256`), fetched(`${url}.sha256.minisig`)]);
  const sum = signedSum(sums, minisig.toString(), name);
  if (sha256(archive) !== sum) throw new Error(`${name} is not what its signed checksum says`);
  const inside = `${name.slice(0, -".tar.gz".length)}/phux`;
  const { exitCode, stdout } = Bun.spawnSync(["tar", "-xzO", inside], { stdin: archive, maxBuffer: 1 << 30 });
  if (exitCode !== 0) throw new Error(`${name} has no ${inside}`);
  return { phux: stdout, sum };
}

/** The page in the newest published build that has one, and the lock that names it. */
export async function newestPage(): Promise<{ lock: Lock; page: Map<string, Uint8Array> }> {
  const releases = await Promise.all(RELEASES.map(fetched));
  const assets = releases.flatMap((release) => (JSON.parse(release.toString()) as { assets: Asset[] }).assets);
  for (const asset of archivesOf(assets)) {
    const { phux, sum } = await phuxOf(asset);
    // next had phux 1.x until 2.0 was on main.
    if (!phux.includes(MARK)) continue;
    const page = unpacked(filesOf(pageIn(phux)));
    const lock: Lock = { commit: ARCHIVE.exec(asset.name)![1]!, archive: asset.name, sha256: sum, files: {} };
    for (const [name, bytes] of page) lock.files[name] = sha256(bytes);
    return { lock, page };
  }
  throw new Error("neither next nor blood has a phux for Linux with a page");
}

async function update(): Promise<void> {
  const { lock, page } = await newestPage();
  const to = join(ROOT, "public", PLACE);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const [name, bytes] of page) writeFileSync(join(to, name), bytes);
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`link-page: the page of phux ${lock.commit}`);
}

/** The files whose bytes differ between two locks. Another commit with the same page is no difference. */
export function changed(ours: Lock, theirs: Lock): string[] {
  const names = new Set([...Object.keys(ours.files), ...Object.keys(theirs.files)]);
  return [...names].filter((name) => ours.files[name] !== theirs.files[name]);
}

async function behind(): Promise<void> {
  const { lock } = await newestPage();
  const files = changed(readLock(), lock);
  if (files.length > 0)
    throw new Error(`phux ${lock.commit} has a newer page (${files.join(", ")}): run bun scripts/link-page.ts update`);
  console.log(`link-page: the page is the one of phux ${lock.commit}`);
}

function check(directory: string): void {
  const wrong = problems(join(directory, PLACE), readLock());
  if (wrong.length > 0) throw new Error(wrong.join("\n"));
  console.log(`link-page: ${directory}/${PLACE} is the page of phux ${readLock().commit}`);
}

if (import.meta.main) {
  const [verb, directory] = process.argv.slice(2);
  if (verb === "update") await update();
  else if (verb === "behind") await behind();
  else if (verb === "check" && directory) check(directory);
  else throw new Error("link-page.ts update | behind | check DIR");
}
