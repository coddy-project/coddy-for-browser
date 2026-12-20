#!/usr/bin/env bash
# Generate both host apps. Xcode references dist/safari, so changes to the
# extension only need another JS build, not a new project or signing setup.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $(uname -s) != Darwin ]]; then
  echo 'Safari resources built in dist/safari. Generating the apps requires macOS and Xcode.' >&2
  exit 1
fi
if [[ -z ${DEVELOPER_DIR:-} && -d /Applications/Xcode.app/Contents/Developer ]]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
project="$PWD/dist/apple/Coddy for Browser/Coddy for Browser.xcodeproj"
if [[ ! -d "$project" ]]; then
  mkdir -p dist/apple
  xcrun safari-web-extension-packager "$PWD/dist/safari" --project-location "$PWD/dist/apple" \
    --app-name 'Coddy for Browser' --bundle-identifier dev.coddy.browser --swift --no-open --no-prompt
fi
printf 'Open %s in Xcode and choose the macOS or iOS scheme.\n' "$project"
