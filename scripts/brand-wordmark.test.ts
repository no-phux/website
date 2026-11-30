import { describe, expect, test } from "bun:test";
import { monoWordmarkUrl } from "../src/lib/brand";
import { wordmarkHtml } from "../src/ui/wordmark";

describe("release-aware wordmark", () => {
  test("rejects a pin missing the canonical artwork rather than typesetting a substitute", () => {
    expect(() => monoWordmarkUrl({ version: "1.4.0", files: {} })).toThrow("canonical mono wordmark");
  });

  test("uses only the installed canonical destination and cache-busts releases", () => {
    expect(monoWordmarkUrl({
      version: "1.5.0",
      files: { "logos/approved-name.svg": { destination: "public/brand/images/mono-wordmark.svg" } },
    })).toBe("/brand/images/mono-wordmark.svg?v=1.5.0");
  });

  test("has an accessible standalone name", async () => {
    const html = await wordmarkHtml();
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="PHUX"');
    expect(html).toContain(`src="${monoWordmarkUrl()}"`);
    expect(html).toContain(`--wordmark-source:url(&quot;${monoWordmarkUrl()}&quot;)`);
  });

  test("can be decorative inside an explicitly named home link", async () => {
    const html = await wordmarkHtml({ decorative: true });
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("aria-label");
  });

  test("renders as phrasing content, so it can sit inside a link or span", async () => {
    const html = await wordmarkHtml({ decorative: true });
    expect(html).toStartWith('<span data-fluid="Wordmark"');
    expect(html).not.toContain("<div");
  });
});
