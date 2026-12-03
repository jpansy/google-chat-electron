#!/bin/bash
# Signs the packaged app and creates a DMG
# Usage: installer-dmg.sh <arm64|x64>
set -e

ARCH="$1"
if [[ "$ARCH" != "arm64" && "$ARCH" != "x64" ]]; then
    echo "Usage: $0 <arm64|x64>"
    exit 1
fi

PACKAGE_VERSION=$(node -p "require('./package.json').version")
APP_NAME="google-chat-electron.app"
SOURCE_APP="./dist/google-chat-electron-darwin-${ARCH}/${APP_NAME}"
OUT_DIR="./dist/installers"
OUT_FILE_PATH="${OUT_DIR}/google-chat-electron-${PACKAGE_VERSION}-darwin-${ARCH}.dmg"

echo "Signing ${SOURCE_APP}"
# Ad-hoc signature: without a valid one, macOS reports the download as damaged
codesign --force --deep --sign - "$SOURCE_APP"
codesign --verify --deep --strict "$SOURCE_APP"

STAGING_DIR=$(mktemp -d)
trap 'rm -rf "$STAGING_DIR"' EXIT
ditto "$SOURCE_APP" "${STAGING_DIR}/${APP_NAME}"
ln -s /Applications "${STAGING_DIR}/Applications"

echo "Creating ${OUT_FILE_PATH}"
mkdir -p "$OUT_DIR"
# hdiutil sometimes fails with "Resource busy" on CI, so retry
for attempt in 1 2 3; do
    if hdiutil create -quiet -ov -volname "Google Chat" -srcfolder "$STAGING_DIR" -format ULMO "$OUT_FILE_PATH"; then
        break
    fi
    if [[ "$attempt" == 3 ]]; then
        exit 1
    fi
    sleep 5
done

hdiutil verify -quiet "$OUT_FILE_PATH"
du -sh "$OUT_FILE_PATH"
echo "Finished!"
