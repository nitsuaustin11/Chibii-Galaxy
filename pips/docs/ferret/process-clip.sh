#!/usr/bin/env bash
# Turn one Higgsfield clip into pips-ready files.
#   usage: process-clip.sh <name> <video-url> [reverse]
# Makes, in gen/: <name>.mp4 (silent), <name>.webm (green removed, transparent),
# <name>-preview.gif (on the pips cream colour, played 3 times).
# Prints how close the first and last frames are (under ~3 = seamless loop).
set -euo pipefail
name="$1"; url="$2"; rev="${3:-}"
here="$(cd "$(dirname "$0")" && pwd)"; out="$here/gen"; mkdir -p "$out"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

curl -sf -o "$tmp/raw.mp4" "$url"
if [ "$rev" = "reverse" ]; then
  ffmpeg -v error -y -i "$tmp/raw.mp4" -an -vf reverse "$out/$name.mp4"
else
  ffmpeg -v error -y -i "$tmp/raw.mp4" -an -c:v copy "$out/$name.mp4"
fi

# Key colour: sample the top-left corner of the first frame.
ffmpeg -v error -y -i "$out/$name.mp4" -frames:v 1 "$tmp/first.png"
ffmpeg -v error -y -sseof -0.05 -i "$out/$name.mp4" -frames:v 1 -update 1 "$tmp/last.png"
key=$(python3 - "$tmp/first.png" "$tmp/last.png" <<'EOF'
import sys
from PIL import Image, ImageChops, ImageStat
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
r, g, bl = a.getpixel((8, 8))
seam = sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
print(f"0x{r:02x}{g:02x}{bl:02x} {seam:.2f}")
EOF
)
color="${key% *}"; seam="${key#* }"

keyf="chromakey=${color}:0.16:0.05,despill=type=green"
ffmpeg -v error -y -i "$out/$name.mp4" -vf "${keyf},format=yuva420p" \
  -c:v libvpx-vp9 -b:v 0 -crf 34 -auto-alt-ref 0 "$out/$name.webm"
ffmpeg -v error -y -stream_loop 2 -i "$out/$name.mp4" -f lavfi -i "color=c=0xf4ecdf:s=640x640:r=24" \
  -filter_complex "[0:v]${keyf}[k];[1:v][k]overlay=shortest=1,fps=15,scale=320:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" \
  "$out/$name-preview.gif"

echo "$name: key $color, first-vs-last difference $seam"
