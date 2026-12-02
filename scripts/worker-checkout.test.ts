import { expect, test } from "bun:test";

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
  expect(ci.some(step => step.run?.includes("bun run --parallel test worker:check"))).toBe(true);
  expect(checkout).toHaveLength(1);
  expect(checkout[0]?.with?.["persist-credentials"]).toBe(false);
  expect(checkout[0]?.with?.["fetch-depth"]).toBeUndefined();
  expect(deploy.some(step => step.run?.includes("bun test worker/src"))).toBe(true);
});

test("site publication downloads the artifact produced after acceptance", async () => {
  const { build, publish } = (await workflow("site-deploy")).jobs;
  const checks = build.steps.findIndex(step => step.run?.includes("verify:home"));
  const upload = build.steps.findIndex(step => step.uses?.startsWith("actions/upload-artifact@"));
  expect(checks).toBeGreaterThanOrEqual(0);
  expect(upload).toBeGreaterThan(checks);
  expect(build.steps[upload]?.with?.["include-hidden-files"]).toBe(true);
  expect(publish.steps.some(step => step.uses?.startsWith("actions/download-artifact@"))).toBe(true);
  expect(publish.steps.some(step => step.run?.includes("bun run build"))).toBe(false);
});
