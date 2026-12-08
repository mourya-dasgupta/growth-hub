#!/usr/bin/env bash
# Draws the app icons (a ten-segment meter, seven and a half full) with ImageMagick.
# Run from the repository root: bash scripts/make-icons.sh
set -euo pipefail
out=public/icons
mkdir -p "$out"

draw() {
  local size=$1 file=$2
  local s=$((size * 1000 / 512))  # scale factor x1000 relative to the 512 px design
  local args=()
  local x0=$((76 * s / 1000)) w=$((30 * s / 1000)) gap=$((6 * s / 1000)) y0=$((196 * s / 1000)) y1=$((316 * s / 1000))
  local colours=('#22d3ee' '#22d8d0' '#26dcb4' '#2ddc9e' '#34d995' '#4fdc85' '#6be177' '#84e468' '#97e65c' '#a3e635')
  for i in 0 1 2 3 4 5 6 7 8 9; do
    local x=$((x0 + i * (w + gap)))
    local x2=$((x + w))
    local c=${colours[$i]}
    if [ "$i" -lt 7 ]; then
      args+=(-fill "$c" -draw "roundrectangle $x,$y0 $x2,$y1 $((6 * s / 1000)),$((6 * s / 1000))")
    elif [ "$i" -eq 7 ]; then
      args+=(-fill '#242834' -draw "roundrectangle $x,$y0 $x2,$y1 $((6 * s / 1000)),$((6 * s / 1000))")
      args+=(-fill "$c" -draw "rectangle $x,$y0 $((x + w / 2)),$y1")
    else
      args+=(-fill '#242834' -draw "roundrectangle $x,$y0 $x2,$y1 $((6 * s / 1000)),$((6 * s / 1000))")
    fi
  done
  convert -size "${size}x${size}" xc:'#0b0c10' "${args[@]}" -strip "PNG32:$out/$file"
}

draw 512 icon-512.png
draw 192 icon-192.png
draw 180 apple-touch-icon.png
