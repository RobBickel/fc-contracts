#!/bin/sh
# Deterministic 12 s, 720p H.264/AAC HLS stream for E2E. Committed so CI never touches a public CDN.
set -e
out="$(dirname "$0")/hls"; mkdir -p "$out"
ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=30 -f lavfi -i sine=frequency=440 -t 12 \
  -c:v libx264 -profile:v main -pix_fmt yuv420p -g 60 -b:v 1500k -c:a aac -b:a 96k \
  -f hls -hls_time 4 -hls_playlist_type vod -hls_segment_filename "$out/seg%03d.ts" "$out/fixture.m3u8"
