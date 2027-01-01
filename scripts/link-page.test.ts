import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { archivesOf, changed, filesOf, isSigned, pageIn, problems, readLock, RELEASE_KEYS, signedSum, unpacked } from "./link-page";

const root = new URL("../", import.meta.url).pathname;
// The two files that CI published beside a phux of the blood channel.
const sums = readFileSync(`${root}scripts/fixtures/link-page/phux.sha256`);
const minisig = readFileSync(`${root}scripts/fixtures/link-page/phux.sha256.minisig`, "utf8");
const [sum = "", archive = ""] = sums.toString().trim().split(/\s+/);

describe("the checksum of a published phux", () => {
  test("counts when a release key signed it", () => {
    expect(signedSum(sums, minisig, archive)).toBe(sum);
  });

  test("counts for nothing when anything about it was changed", () => {
    const other = Buffer.from(sums.toString().replace(sum[0]!, sum[0] === "a" ? "b" : "a"));
    expect(isSigned(other, minisig)).toBe(false);
    expect(isSigned(sums, minisig.replace("trusted comment: phux", "trusted comment: Phux"))).toBe(false);
    expect(isSigned(sums, minisig, [RELEASE_KEYS[1]!])).toBe(false);
    expect(isSigned(sums, "")).toBe(false);
    expect(() => signedSum(other, minisig, archive)).toThrow("no signature of a release key");
    // A signed one of another archive.
    expect(() => signedSum(sums, minisig, "phux-blood.other.tar.gz")).toThrow("not one of");
  });
});

test("only another page is behind, not another commit with the same one", () => {
  const ours = readLock();
  expect(changed(ours, { ...ours, commit: "other", sha256: "other" })).toEqual([]);
  expect(changed(ours, { ...ours, files: { ...ours.files, "phux.js": "other", "new.js": "new" } })).toEqual(["phux.js", "new.js"]);
});

test("the newest phux of next and blood comes first, whichever it is", () => {
  const commit = "a".repeat(40);
  const asset = (name: string, created_at: string) => ({ name, created_at, browser_download_url: "" });
  const linux = (channel: string) => `phux-${channel}.${commit}-x86_64-unknown-linux-gnu.tar.gz`;
  const names = (next: string, blood: string) =>
    archivesOf([
      asset(linux("blood"), blood), asset(linux("next"), next), asset(`${linux("next")}.sha256`, "2027-09-09T00:00:00Z"),
      asset(linux("desktop-next"), "2027-09-09T00:00:00Z"), asset(linux("next").replace("x86_64", "aarch64"), "2027-09-09T00:00:00Z"),
    ]).map(({ name }) => name);
  expect(names("2026-12-31T00:00:00Z", "2027-01-01T00:00:00Z")).toEqual([linux("blood"), linux("next")]);
  expect(names("2027-01-02T00:00:00Z", "2027-01-01T00:00:00Z")).toEqual([linux("next"), linux("blood")]);
});

describe("the page in a phux", () => {
  const page = Buffer.from("a.html 2\nb.js 3\n\nhijs!");
  const phuxOf = (length: number, room: number) => {
    const numbers = Buffer.alloc(24);
    numbers.writeBigUInt64LE(BigInt(length), 8);
    numbers.writeBigUInt64LE(BigInt(room), 16);
    return Buffer.concat([Buffer.from("...phux carries its web page here:\n"), numbers, page, Buffer.alloc(4)]);
  };

  test("is taken out with its files", () => {
    const files = filesOf(pageIn(phuxOf(page.length, page.length + 4)));
    expect([...files].map(([name, bytes]) => [name, bytes.toString()])).toEqual([["a.html", "hi"], ["b.js", "js!"]]);
  });

  const whole: [string, Buffer][] = [
    ["index.html", Buffer.from("hi")], ["phux.css", Buffer.from("hi")], ["phux.js", Buffer.from("hi")], ["phux.wasm.gz", gzipSync("module")],
  ];

  test("is given out unpacked, with each file that it brings", () => {
    const files = new Map([...whole, ["Icons.ttf.gz", gzipSync("icons")], ["JetBrainsMono-OFL.txt", Buffer.from("free")]]);
    expect([...unpacked(files)].map(([name, bytes]) => [name, Buffer.from(bytes).toString()])).toEqual([
      ["index.html", "hi"], ["phux.css", "hi"], ["phux.js", "hi"], ["phux.wasm", "module"], ["Icons.ttf", "icons"], ["JetBrainsMono-OFL.txt", "free"],
    ]);
  });

  test("is refused with a file that its host would not give out, or without one that it needs", () => {
    for (const name of ["../a.js", "a/b.js", "", ".js", "a.js?b"])
      expect(() => unpacked(new Map([...whole, [name, Buffer.from("")]]))).toThrow("a file named");
    expect(() => unpacked(new Map([...whole, ["a.js", Buffer.from("")], ["a.js.gz", gzipSync("")]]))).toThrow("a.js twice");
    for (const [missing] of whole)
      expect(() => unpacked(new Map(whole.filter(([name]) => name !== missing)))).toThrow(`no ${missing.replace(".gz", "")}`);
  });

  test("is refused when it is not whole", () => {
    expect(() => pageIn(Buffer.from("a phux without one"))).toThrow("no one place");
    expect(() => pageIn(Buffer.concat([phuxOf(4, 4), phuxOf(4, 4)]))).toThrow("no one place");
    expect(() => pageIn(phuxOf(0, 4))).toThrow("cut short");
    expect(() => pageIn(phuxOf(page.length, 4))).toThrow("cut short");
    expect(() => pageIn(phuxOf(page.length, 400))).toThrow("cut short");
    expect(() => filesOf(page.subarray(0, -1))).toThrow("do not add up");
  });
});

describe("the page in this repository", () => {
  test("is the published one that the lock names", () => {
    const lock = readLock();
    expect(lock.archive).toContain(lock.commit);
    expect(problems(`${root}public/connect/2`, lock)).toEqual([]);
  });

  test("a changed, a missing and a foreign file are each named", () => {
    const directory = mkdtempSync(join(tmpdir(), "link-page-"));
    try {
      writeFileSync(join(directory, "phux.js"), "other");
      writeFileSync(join(directory, "more.js"), "");
      const lock = { ...readLock(), files: { "phux.js": "0", "index.html": "0" } };
      expect(problems(directory, lock)).toEqual([
        "phux.js is not the published one", "index.html is missing", "more.js is not of the page",
      ]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  test("loads nothing but its own files", () => {
    const html = readFileSync(`${root}public/connect/2/index.html`, "utf8");
    const loaded = [...html.matchAll(/(?:src|href)="([^"]*)"/g)].map((found) => found[1]);
    expect(loaded).toEqual(["phux.css", "phux.js"]);
    expect(html).toContain("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'");
  });
});
