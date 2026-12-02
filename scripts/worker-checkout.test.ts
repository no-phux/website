import { expect, test } from "bun:test";
import { join } from "node:path";
import { phuxRoot } from "./phux-root.ts";

type Workflow = { jobs: Record<string, { steps: { uses?: string; with?: Record<string, unknown>; run?: string }[] }> };

async function workflow(name: string): Promise<Workflow> {
  return Bun.YAML.parse(
    await Bun.file(new URL(`../.github/workflows/${name}.yml`, import.meta.url)).text(),
  ) as Workflow;
}

test("history-dependent checks stay in CI; the demo deploy uses a shallow checkout", async () => {
  const ci = (await workflow("ci")).jobs.test.steps;
  const deploy = (await workflow("site-deploy-worker")).jobs.worker.steps;
  const checkout = deploy.filter(step => step.uses?.startsWith("actions/checkout@"));
  expect(ci.find(step => step.uses?.startsWith("actions/checkout@"))?.with?.["fetch-depth"]).toBe(0);
  expect(ci.some(step => step.run === "bun run test")).toBe(true);
  expect(checkout).toHaveLength(1);
  expect(checkout[0]?.with?.["persist-credentials"]).toBe(false);
  expect(checkout[0]?.with?.["fetch-depth"]).toBeUndefined();
  expect(deploy.some(step => step.run?.includes("bun test worker/src"))).toBe(true);
});

test("pins the native binary and Zig toolchain to the checked-out phux release", async () => {
  const phux = phuxRoot(join(import.meta.dir, ".."));
  const dockerfile = await Bun.file(new URL("../worker/Dockerfile", import.meta.url)).text();
  const cargo = await Bun.file(join(phux, "Cargo.toml")).text();
  const zigPins = await Bun.file(join(phux, ".config/zig-toolchain.json")).json() as {
    version: string;
    archives: { "x86_64-linux": { sha256: string } };
  };
  const version = cargo.match(/\[workspace\.package\][\s\S]*?^version = "([^"]+)"/m)?.[1];
  const libghosttyRev = cargo.match(/libghostty-rs\.git", rev = "([0-9a-f]{40})"/)?.[1];
  const phuxRevision = dockerfile.match(/^ARG PHUX_REVISION=([0-9a-f]{40})$/m)?.[1];

  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(dockerfile).toContain(`ARG PHUX_VERSION=${version}`);
  expect(dockerfile).toContain('test "$(/usr/local/bin/phux --version)" = "phux $PHUX_VERSION"');
  expect(phuxRevision).toMatch(/^[0-9a-f]{40}$/);
  expect(dockerfile).toContain(`https://github.com/no-phux/phux/archive/${phuxRevision}.tar.gz`);
  expect(libghosttyRev).toMatch(/^[0-9a-f]{40}$/);
  expect(dockerfile).toContain(`ARG LIBGHOSTTY_REVISION=${libghosttyRev}`);
  expect(dockerfile).toContain(`https://github.com/phall1/libghostty-rs/archive/${libghosttyRev}.tar.gz`);
  expect(dockerfile).toContain(`ARG ZIG_VERSION=${zigPins.version}`);
  expect(dockerfile).toContain(`zig-x86_64-linux-${zigPins.version}.tar.xz`);
  expect(dockerfile).toContain(zigPins.archives["x86_64-linux"].sha256);
});
