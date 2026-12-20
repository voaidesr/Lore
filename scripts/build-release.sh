#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
target=""
if [ "$#" -gt 0 ]; then
  if [ "$#" -ne 2 ] || [ "$1" != "--target" ] || [ -z "$2" ]; then
    echo "Usage: $0 [--target <rust-target-triple>]" >&2
    exit 2
  fi
  target="$2"
fi
host="$(rustc -vV | sed -n 's/^host: //p')"
[ -n "$target" ] || target="$host"
case "$target" in
  aarch64-apple-darwin|x86_64-apple-darwin) bundles="app,dmg" ;;
  x86_64-unknown-linux-gnu|aarch64-unknown-linux-gnu) bundles="rpm" ;;
  *) echo "Unsupported release target: $target" >&2; exit 2 ;;
esac
case "$(uname -s):$target" in
  Darwin:*-apple-darwin|Linux:*-unknown-linux-gnu) ;;
  *) echo "Target $target cannot be packaged on this host." >&2; exit 2 ;;
esac
version="$(node -p "require('./package.json').version")"
release_dir="$ROOT_DIR/release"
bundle_dir="$ROOT_DIR/src-tauri/target/$target/release/bundle"
# Clear only this target's bundle output so missing bundles cannot be mistaken for fresh ones.
rm -rf "$bundle_dir" "$release_dir"
mkdir -p "$release_dir"
npm ci
npm run tauri -- build --target "$target" --bundles "$bundles" -- --locked
if [ "$bundles" = "rpm" ]; then
  set -- "$bundle_dir"/rpm/*.rpm
  [ "$#" -eq 1 ] && [ -f "$1" ] || { echo "Expected exactly one RPM bundle." >&2; exit 1; }
  cp "$1" "$release_dir/Lore-$version-$target.rpm"
else
  set -- "$bundle_dir"/dmg/*.dmg
  [ "$#" -eq 1 ] && [ -f "$1" ] || { echo "Expected exactly one DMG bundle." >&2; exit 1; }
  cp "$1" "$release_dir/Lore-$version-$target.dmg"
  set -- "$bundle_dir"/macos/*.app
  [ "$#" -eq 1 ] && [ -d "$1" ] || { echo "Expected exactly one .app bundle." >&2; exit 1; }
  tar -czf "$release_dir/Lore-$version-$target.app.tar.gz" -C "$(dirname "$1")" "$(basename "$1")"
fi
(
  cd "$release_dir"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum ./* | sed 's|  ./|  |' > SHA256SUMS
  else
    shasum -a 256 ./* | sed 's|  ./|  |' > SHA256SUMS
  fi
)
ls -lh "$release_dir"
