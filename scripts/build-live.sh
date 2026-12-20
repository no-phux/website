#!/usr/bin/env bash
# Rebuild /live/: the phux stage in www/ (a Rune app) compiled to wasm into public/live/.
#
# The deploy image has no Rust, so the output is committed, as the hero kernel
# (scripts/build-hero.sh) is. Re-run this whenever www/ or its Rune pin changes.
#
# Requires rustc with wasm32-unknown-unknown, binaryen's wasm-opt and the
# wasm-bindgen CLI at the version in www/Cargo.lock.
set -euo pipefail

SITE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$SITE_DIR/www"
OUT="$SITE_DIR/public/live"

cd "$APP"
cargo fetch --locked
# Rune ships its web build script in its source tree; use the one from the pinned revision.
rune_manifest="$(cargo metadata --format-version 1 --locked \
  | python3 -c 'import json,sys; print(next(p["manifest_path"] for p in json.load(sys.stdin)["packages"] if p["name"] == "rune"))')"
web_build="$(cd "$(dirname "$rune_manifest")/../.." && pwd)/scripts/web-build.sh"

build="$(mktemp -d)"
trap 'rm -rf "$build"' EXIT
CARGO_PROFILE_RELEASE_OPT_LEVEL=z CARGO_PROFILE_RELEASE_LTO=fat \
  bash "$web_build" phux-www --out "$build" --opt

js="$(grep -o "app\.js?v=[0-9a-f]*" "$build/index.html" | cut -d= -f2)"
wasm="$(grep -o "app_bg\.wasm?v=[0-9a-f]*" "$build/index.html" | cut -d= -f2)"
bytes="$(wc -c < "$build/app_bg.wasm" | tr -d ' ')"

rm -rf "$OUT"
mkdir -p "$OUT"
cp "$build/app.js" "$build/app_bg.wasm" "$OUT/"
cp -R "$build/snippets" "$OUT/snippets"
sed -e "s/__JS__/$js/" -e "s/__WASM__/$wasm/" -e "s/__BYTES__/$bytes/" "$APP/index.html" > "$OUT/index.html"

echo "live: $bytes bytes of wasm in ${OUT#"$SITE_DIR"/}"
