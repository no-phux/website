# phux site + demo infrastructure (Alchemy)

Two [Alchemy](https://alchemy.run) stacks, both stage `prod` on the phux
Cloudflare account:

| Stack        | File             | Worker                                                     | Deployed by |
| ------------ | ---------------- | ---------------------------------------------------------- | ----------- |
| `phux-site`  | `alchemy.run.ts` | `phux-site`: `../host` router + `../dist` assets + `TelemetryDO`, phux.sh + docs.phux.sh | `site-deploy.yml` |
| `phux-demo`  | `demo.run.ts`    | `phux-demo`: `../worker` (SessionDO/GlobalCapDO/RateLimitDO + edge WASM) + the native `PhuxSessionContainer` application, shell.phux.sh + `phux.sh/auth/*` | `site-deploy-worker.yml`, `site-native-control.yml` |

Both Workers have a service binding to the private `phux-ops-analytics`
Worker, whose stack lives in `no-phux/ops`.

`phux.computer` and `www.phux.computer` are also custom domains on `phux-site`.
They permanently redirect (301) to `https://phux.sh`, preserving the path and
query string. Alchemy manages their DNS and TLS through Workers custom domains;
they need no separate DNS records or zone Redirect Rules. Both zones must be in
the phux account and accessible to the deployment credential.

```sh
bun install
bun run plan          # site:  alchemy plan  --stage prod --profile phux
bun run deploy        # site:  alchemy deploy --stage prod --profile phux
bun run plan:demo     # demo (needs Containers read on the token)
bun run deploy:demo   # demo (see image pin below if a native app exists)
bun run dev:demo      # demo-dev.ts: the demo Worker locally, edge only, :8787
```

- **Profile:** local commands use the `phux` [Alchemy profile](https://alchemy.run/environments/profiles)
  (`alchemy profile show --profile phux`). `account.ts` refuses every
  Cloudflare account but phux's, including one picked up from exported
  `CLOUDFLARE_*` variables. CI uses `CLOUDFLARE_API_TOKEN` /
  `CLOUDFLARE_ACCOUNT_ID`.
- **State:** none is shared. Each run starts empty and re-adopts what is live:
  the Workers by their `alchemy:*` tags, the container application by name
  (`phux-demo-phuxsessioncontainer`). Durable Object migrations, custom domains
  and routes are reconciled against the live Worker, not state. Both Workers
  are `retain()`ed, so removing them from code never deletes them.
- **Durable Objects:** migrations are derived from the `env` binding names.
  Renaming a DO binding or class without Alchemy's `transferredFrom`/rename
  semantics deletes that class's data.
- **Native kill switch:** `PHUX_NATIVE_ENABLED` defaults to `false`. Prefer
  `site-native-control.yml` for production; it preserves the attached image
  when parking native and resolves a published image when enabling it.
  For a local production plan or deploy against an existing container app,
  set `PHUX_NATIVE_IMAGE` to its current account-scoped registry digest.
- **Secrets** are put on the Workers with `bunx wrangler secret put NAME
  --name phux-site` / `--name phux-demo` and are kept across deploys
  (`../DEPLOY.md`).
- Only stage `prod` exists. Never `alchemy destroy`.

## Production workflows

Docs and installers live in `no-phux/phux`. A relevant change there sends
`phux-content`, which checks out that source revision to build the site.

- `site-deploy.yml` builds and checks the same assets on PRs and on production
  runs (main pushes, content dispatches, the Monday cron, or manual dispatch).
  Only main publishes. Browser checks run in parallel against the build;
  the publish and live smoke jobs consume its verified artifact. Failed jobs
  can be rerun without rerunning earlier successful jobs.
  Screenshots are captured locally or when `PHUX_CAPTURE_SCREENSHOTS=1`.
- `site-deploy-worker.yml` validates and deploys the demo, then smokes the edge
  shell and pairing. If native is enabled, it also checks native and fallback.
- `site-native-monitor.yml` runs the wire and pairing probes every six hours,
  with a manual option to exercise native fallback.
- `site-native-control.yml` parks or enables native sessions on demand.
- `site-rollback-worker.yml` rolls back to an existing Worker version by ID.
