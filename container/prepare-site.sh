#!/usr/bin/env bash
# Provision a fresh EmDash site directory from the pre-built template.
#
# The template at /opt/emdash-template already has node_modules installed at
# image-build time (the "snapshot"), so we never run `npm install` per site.
# node_modules is hard-linked (instant, shared, read-only); everything else is
# copied as real files so the per-site seed/db/config can be customised safely.
set -euo pipefail

ID="${1:?usage: prepare-site.sh <site-id>}"
SRC="/opt/emdash-template"
DEST="/workspace/${ID}"

if [ -d "$DEST" ]; then
  echo "already-prepared:${DEST}"
  exit 0
fi

mkdir -p "$DEST"
# Hard-link the heavy, read-only dependency tree (instant, no copy cost).
cp -al "$SRC/node_modules" "$DEST/node_modules"
# Copy every other top-level entry as real files (safe to overwrite per site).
find "$SRC" -maxdepth 1 -mindepth 1 ! -name node_modules -exec cp -a {} "$DEST/" \;

echo "prepared:${DEST}"
