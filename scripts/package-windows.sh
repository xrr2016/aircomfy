#!/usr/bin/env bash
# Package the Windows app and stamp its artifacts with the version from
# nsh.json: AirComfy-<version>.zip and AirComfy-<version>-setup.exe.
set -euo pipefail
cd "$(dirname "$0")/.."

nsh package --target windows

v="$(node -p "require('./nsh.json').version")"
out=.nsh/out

if [ -f "$out/AirComfy.zip" ]; then
  mv -f "$out/AirComfy.zip" "$out/AirComfy-$v.zip"
else
  echo "error: nsh did not write $out/AirComfy.zip" >&2
  exit 1
fi

if [ -f "$out/AirComfy-setup.exe" ]; then
  mv -f "$out/AirComfy-setup.exe" "$out/AirComfy-$v-setup.exe"
else
  echo "warn: no installer; install Inno Setup 6 and package again" >&2
fi

echo "packaged $out/AirComfy-$v.zip"
[ -f "$out/AirComfy-$v-setup.exe" ] && echo "packaged $out/AirComfy-$v-setup.exe"
