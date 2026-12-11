#!/bin/sh
# 把 look.cjs 拍的八张拼成一张（四列两行）。用法：tools/look-sheet.sh <目录> [输出.jpg]
d="$1"; o="${2:-$d/sheet.jpg}"
ffmpeg -v error -y -i "$d/aerial.png" -i "$d/plaza.png" -i "$d/facade.png" -i "$d/quay.png" -i "$d/lane.png" -i "$d/dusk.png" -i "$d/night.png" -i "$d/nightlane.png" \
  -filter_complex "[0][1][2][3]hstack=inputs=4[a];[4][5][6][7]hstack=inputs=4[b];[a][b]vstack,scale=1600:-1" -q:v 3 "$o" && echo "$o"
