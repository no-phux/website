#!/usr/bin/env bash
# The publishing contract that used to live in phux scripts/check-install-surface.sh.
# Installer bytes stay in no-phux/phux. This repo copies them at build time and
# proves the deploy still serves those bytes.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
failures=0

require() {
  if ! grep -Fq -- "$2" "$ROOT/$1"; then
    echo "missing: $1: $2" >&2
    failures=$((failures + 1))
  fi
}

forbid() {
  if grep -Fq -- "$2" "$ROOT/$1"; then
    echo "stale claim: $1: $2" >&2
    failures=$((failures + 1))
  fi
}

require scripts/sync-docs.ts 'scripts/install.sh'
require scripts/sync-docs.ts '"public/install", "public/install.sh"'
require scripts/sync-docs.ts 'scripts/install-desktop.sh'
require scripts/sync-docs.ts '"public/install-desktop", "public/install-desktop.sh"'
require scripts/sync-docs.ts 'scripts/preview-2.sh'
require scripts/sync-docs.ts '"public/preview-2"'
require scripts/sync-docs.ts 'must start with #!/bin/sh'
forbid scripts/sync-docs.ts 'phall1/phux'
forbid scripts/sync-docs.ts 'scripts/install-cockpit.sh'

require .gitignore 'public/install'
require .gitignore 'public/install.sh'
require .gitignore 'public/install-desktop'
require .gitignore 'public/install-desktop.sh'
require .gitignore 'public/preview-2'
forbid .gitignore 'public/install-cockpit'
require public/_headers '/install-desktop'
require public/_headers '/preview-2'
forbid public/_headers '/install-cockpit'

require .github/workflows/site-deploy.yml 'repository: no-phux/phux'
require .github/workflows/site-deploy.yml 'cmp phux/scripts/install-desktop.sh dist/install-desktop'
require .github/workflows/site-deploy.yml 'cmp phux/scripts/install-desktop.sh dist/install-desktop.sh'
require .github/workflows/site-deploy.yml 'cmp phux/scripts/preview-2.sh dist/preview-2'
require .github/workflows/site-deploy.yml 'https://phux.sh/preview-2?deployed='
require .github/workflows/site-deploy.yml 'bun scripts/link-page.ts check dist'
require .github/workflows/site-deploy.yml 'for page in https://phux.sh/connect/2/ https://link.phux.computer/; do'
require .github/workflows/site-deploy.yml '"$1$2?deployed=${GITHUB_SHA}"'
require .github/workflows/site-deploy.yml 'cmp "dist/connect/2/${2:-index.html}" "$downloaded"'
require .github/workflows/site-deploy.yml 'for path in connect install overview mcp; do'
require public/_headers '/connect/2/*'
require .github/workflows/site-deploy.yml 'cmp "dist/$path" "$downloaded"'
require .github/workflows/site-deploy.yml 'Verify the installers are served'
require .github/workflows/site-deploy.yml 'if [ "$shebang" != '"'"'#!/bin/sh'"'"' ]; then'

require src/features/install/install.ts 'install-desktop | sh'
require src/features/install/install.ts 'id: "mobile", label: "Mobile", command: ""'
require src/pages/index.astro 'blood/landing.wasm'
require src/pages/classic.astro 'installTargets'
# The homepage's iPhone access lives in the install dock island; /more keeps
# the static form. Both post the same TestFlight request.
require src/pages/classic.astro 'renderInstallDock('
require src/pages/classic.astro 'testflight: iosDownload'
require src/features/install/install-dock.ts '.id("beta-form")'
require src/features/install/install-dock.ts 'href: h.props.testflight'
require src/features/install/install-dock.ts 'requestBeta(email, website)'
require src/features/install/MobileAccessForm.astro 'id="beta-form"'
require src/features/install/MobileAccessForm.astro 'href: iosDownload'
require src/pages/more.astro '<MobileAccessForm'
require src/pages/more.astro 'wireBetaRequest('
# The homepage install switcher names only shipped platforms.
for page in src/pages/index.astro src/pages/classic.astro blood/landing.blood; do
  forbid "$page" 'iPhone'
  forbid "$page" 'Android'
  forbid "$page" 'TestFlight'
  forbid "$page" '-s -- --channel next'
done
forbid src/features/install/install.ts '-s -- --channel next'

if [ "$failures" -ne 0 ]; then
  echo "publish contract: $failures failure(s)" >&2
  exit 1
fi
echo "publish contract ok"
