#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
# Rust panic locations can otherwise include the builder's home directory.
export RUSTFLAGS="--remap-path-prefix=$HOME=/build"
cargo gc build --manifest-path hero/Cargo.toml --target wasm32-unknown-unknown --release --locked
wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
  --enable-multivalue --enable-reference-types \
  hero/target/wasm32-unknown-unknown/release/phux_hero.wasm -o src/features/playground/phux.wasm
