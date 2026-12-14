#!/bin/bash
# ALMOVA: publishes the Android app on the site's "Baixar o app" page (/baixar).
#
#   sudo bash publicar-apk.sh https://github.com/.../ALMOVA.apk [sha256]
#   sudo bash publicar-apk.sh /caminho/do/ALMOVA.apk [sha256]
#
# The file replaces the one published before in one step, so nobody downloads
# half a file. With the sha256 the download is checked against it.
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

fail() { printf '\n\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }

source="${1:-}"
expected="${2:-}"
[ -n "$source" ] || fail "informe o endereço ou o arquivo do APK: sudo bash $0 <endereço ou arquivo>"

mkdir -p download
chmod 755 download
tmp=$(mktemp download/.almova.apk.XXXXXX)
trap 'rm -f "$tmp"' EXIT

if [[ "$source" == https://* ]]; then
    curl -fsSL --retry 3 -o "$tmp" "$source" || fail "não consegui baixar $source"
else
    [ -f "$source" ] || fail "arquivo não encontrado: $source"
    cp "$source" "$tmp"
fi

# An APK is a ZIP holding AndroidManifest.xml
python3 - "$tmp" <<'PY' || fail "o arquivo não é um APK do Android"
import sys, zipfile
try:
    names = zipfile.ZipFile(sys.argv[1]).namelist()
except zipfile.BadZipFile:
    sys.exit(1)
sys.exit(0 if 'AndroidManifest.xml' in names else 1)
PY

if [ -n "$expected" ]; then
    actual=$(sha256sum "$tmp" | cut -d' ' -f1)
    [ "$actual" = "${expected,,}" ] || fail "o APK baixado não confere com o sha256 informado"
fi

chmod 644 "$tmp"
mv "$tmp" download/almova.apk
trap - EXIT
size=$(du -h download/almova.apk | cut -f1)
echo "Publicado: download/almova.apk ($size). Ele já aparece em /baixar."
