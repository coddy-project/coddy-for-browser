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
app='Coddy for Browser'
packager() {
  xcrun safari-web-extension-packager "$PWD/dist/safari" --project-location "$1" \
    --app-name "$app" --bundle-identifier dev.coddy.browser --swift --no-open --no-prompt "${@:2}"
}

if [[ $# == 0 ]]; then
  project="$PWD/dist/apple/$app/$app.xcodeproj"
  if [[ ! -d "$project" ]]; then
    mkdir -p dist/apple
    packager "$PWD/dist/apple"
  fi
  printf 'Open %s in Xcode and choose the macOS or iOS scheme.\n' "$project"
  exit 0
fi
if [[ $# != 1 || $1 != --archive ]]; then
  echo 'Usage: package-safari.sh [--archive]' >&2
  exit 2
fi

# Never package a developer's local project or Xcode user data.
work=$(mktemp -d "${TMPDIR:-/tmp}/coddy-safari.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
version=$(node -p 'require("./dist/safari/manifest.json").version')
base="coddy-for-browser-safari"
mkdir -p "$work/source" "$work/packages"
packager "$work/source" --copy-resources
project_zip="$work/packages/$base-xcode-$version.zip"
ditto -c -k --norsrc --keepParent "$work/source/$app" "$project_zip"

# Build the exported project after relocating it, without the source tree.
ditto -x -k "$project_zip" "$work/export"
rm -rf "$work/source"
build_app() {
  local scheme=$1 platform=$2 configuration=$3 name=$4
  local derived="$work/build-$scheme"
  xcodebuild -project "$work/export/$app/$app.xcodeproj" -scheme "$app ($scheme)" \
    -configuration Release -destination "generic/platform=$platform" \
    -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO build
  local bundle="$derived/Build/Products/$configuration/$app.app"
  local resources="$bundle/PlugIns/$app Extension.appex"
  if [[ $scheme == macOS ]]; then
    resources="$bundle/Contents/PlugIns/$app Extension.appex/Contents/Resources"
  fi
  cmp "$PWD/dist/safari/manifest.json" "$resources/manifest.json"
  ditto -c -k --norsrc --keepParent "$bundle" "$work/packages/$base-$name-$version.zip"
}
build_app macOS macOS Release macos-unsigned
build_app iOS 'iOS Simulator' Release-iphonesimulator ios-simulator
mv "$work/packages/"*.zip dist/
