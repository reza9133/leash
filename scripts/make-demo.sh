#!/usr/bin/env bash
# Records the walkthrough video of the web app and turns it into the files the site serves from frontend/public/demo:
#   leash-walkthrough.mp4 (H.264), .webm, .jpg (poster), .vtt (captions) and chapters.json.
# Needs Chromium through Playwright (cd frontend && npm install && npx playwright install chromium) and ffmpeg.
#   bash scripts/make-demo.sh
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
out="${DEMO_DIR:-/tmp/leash-demo}"
dest="$here/frontend/public/demo"
export GENVM_VERSION="${GENVM_VERSION:-v0.6.0-rc16}"
rm -rf "$out"; mkdir -p "$out" "$dest"
cd "$here/frontend"
npm run build >/dev/null
DEMO_DIR="$out" node tests/e2e/demo-video.mjs
cd "$out"
# the poster is a frame from the middle of the new-features part
dur="$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 leash-walkthrough.webm)"
ffmpeg -v error -y -i leash-walkthrough.webm -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart -an leash-walkthrough.mp4
ffmpeg -v error -y -i leash-walkthrough.webm -c:v libvpx-vp9 -b:v 0 -crf 38 -deadline realtime -cpu-used 8 -row-mt 1 -an leash-walkthrough.small.webm
ffmpeg -v error -y -ss "$(python3 -c "print(round(float('$dur')*0.30, 2))")" -i leash-walkthrough.mp4 -frames:v 1 -q:v 3 leash-walkthrough.jpg
mv leash-walkthrough.small.webm leash-walkthrough.webm
cp leash-walkthrough.mp4 leash-walkthrough.webm leash-walkthrough.jpg leash-walkthrough.vtt chapters.json "$dest/"
ls -la "$dest"
