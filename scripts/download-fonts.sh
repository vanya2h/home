#!/bin/sh
# Downloads the licensed Suisse Intl files from the private bucket into the given directory.
# Runs in the Docker build only: the repo is public, so the files must never be committed.
# Any missing variable, failed download or checksum mismatch exits non-zero and fails the build.
set -eu

out="${1:?usage: download-fonts.sh <output directory>}"
checksums="$(cd "$(dirname "$0")" && pwd)/suisse-intl.sha256"

: "${FONTS_BUCKET:?is not set}"
: "${FONTS_ENDPOINT:?is not set}"
: "${FONTS_REGION:?is not set}"
: "${FONTS_ACCESS_KEY_ID:?is not set}"
: "${FONTS_SECRET_ACCESS_KEY:?is not set}"

# Railway buckets use virtual-hosted URLs: https://<bucket>.<endpoint host>/<key>
base="${FONTS_ENDPOINT%%://*}://${FONTS_BUCKET}.${FONTS_ENDPOINT#*://}"
base="${base%/}/suisse-intl"

mkdir -p "$out"
while read -r _ file; do
  echo "Downloading $file"
  # The credentials go through stdin, so they never show up in the process list.
  printf 'user = "%s:%s"\n' "$FONTS_ACCESS_KEY_ID" "$FONTS_SECRET_ACCESS_KEY" |
    curl --config - --aws-sigv4 "aws:amz:${FONTS_REGION}:s3" \
      --fail --silent --show-error --retry 3 --connect-timeout 10 --max-time 60 \
      --output "$out/$file" "$base/$file"
done <"$checksums"

cd "$out"
sha256sum -c "$checksums"
