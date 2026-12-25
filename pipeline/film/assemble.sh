#!/bin/bash
# frames + captions → 1080×1920 video. assemble.sh <film dir> <out.mp4>
set -e
cd "$1"
fade() { echo "format=rgba,fade=in:st=$1:d=0.4:alpha=1,fade=out:st=$2:d=0.4:alpha=1"; }
ffmpeg -y -loglevel error -framerate 24 -i film/%04d.png \
  -loop 1 -framerate 24 -t 15 -i cap1.png -loop 1 -framerate 24 -t 15 -i cap2.png -loop 1 -framerate 24 -t 15 -i cap3.png -loop 1 -framerate 24 -t 15 -i cap4.png \
  -filter_complex "[0]scale=1080:1920:flags=lanczos,tpad=stop_mode=clone:stop_duration=1[v];[1]$(fade 0.7 3.9)[a];[2]$(fade 5.2 9.2)[b];[3]$(fade 10.6 12.5)[c];[4]format=rgba,fade=in:st=13:d=0.5:alpha=1[d];[v][a]overlay[x];[x][b]overlay[y];[y][c]overlay[z];[z][d]overlay=eof_action=repeat,format=yuv420p" \
  -c:v libx264 -crf 17 -preset slow -movflags +faststart "$2"
