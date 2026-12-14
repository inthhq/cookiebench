#!/usr/bin/env bash
# Export an existing script fixture for Vercel. Measurements always run the
# fixture server, which also records each controlled request.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
source_dir="$root/benchmarks/$1/dist"
mkdir -p dist/page-assets
cp -R "$source_dir/assets" "$source_dir/baseline.html" dist/
cp "$source_dir/$2" dist/index.html
if [ "$2" = index.html ]; then
  cp -R "$source_dir/vendor" dist/
fi
cp "$root"/packages/fixture-support/assets/{courtyard.png,reading-list.js,reading-list.json} dist/page-assets/
cp "$root/scripts/controlled.js" dist/
