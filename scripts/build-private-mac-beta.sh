#!/usr/bin/env bash
# Local private beta evaluation only. No publication or security bypass.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "Run this on your Mac, not CloudShell."; exit 1; }
for tool in git node npm cargo xcrun; do
  command -v "$tool" >/dev/null || { echo "Missing prerequisite: $tool. Nothing has been installed or replaced."; exit 1; }
done
node -e 'if(Number(process.versions.node.split(".")[0])<24){console.error("Node 24 or newer required.");process.exit(1)}'
sdk="$(xcrun --sdk macosx --show-sdk-version)"
[[ "${sdk%%.*}" -ge 26 ]] || { echo "Xcode 26 SDK required for the native Liquid Glass bridge."; exit 1; }
if [[ ! -d dade-source ]]; then git clone https://github.com/Pajic-LLC/DADE.git dade-source; fi
git -C dade-source fetch origin d1006611d9d9630fc39fd18050fb961ff43b543b
git -C dade-source checkout --detach d1006611d9d9630fc39fd18050fb961ff43b543b
cargo build --locked --release --bin dade-beta --manifest-path dade-source/native/vice-provider/Cargo.toml
npx --yes pnpm@11.25.0 install --frozen-lockfile
node scripts/stage-deeds-production.mjs
node scripts/prepare-mac-icon.mjs
node node_modules/electron/install.js
export CSC_IDENTITY_AUTO_DISCOVERY=false
npx --yes pnpm@11.25.0 run pack
node scripts/verify-editor-package-boundary.mjs
arch="$(uname -m)"
if [[ "$arch" == arm64 ]]; then candidate="release/mac-arm64/Chomp.app"; else candidate="release/mac/Chomp.app"; fi
test -d "$candidate"
codesign --verify --deep --strict "$candidate"
printf '\nPrivate, ad-hoc signed evaluation app built at:\n%s/%s\nNot a notarized release. Existing installed Chomp was not replaced.\n' "$PWD" "$candidate"
