#!/usr/bin/env bash
# One test Reel through the REAL server worker (worker.mjs, gates on) against a local stand-in for the site
# (mock-site.mjs): proves the renderer on ahura-render-worker draws today's video/ code. Run from video/ by the by-hand
# job «divan-test». Nothing is sent to divan.ahura.cloud, posted, scheduled or queued.
# Results (R3 secret): /data/cache/out/divan-test/server-check-1211/
set -uo pipefail
IN=${IN:-review/week-1205/divan-1205-c}
OUT=/data/cache/out/divan-test/server-check-1211
rm -rf "$OUT"; mkdir -p "$OUT"
log() { echo "[server-check] $*"; }
log "input $(basename "$IN"), commit $(cat ../.ahura-sha 2>/dev/null || echo ?), quiet ${QUIET_UTC:-16:30-18:30} UTC"
node build.mjs > "$OUT/build.txt" 2>&1 || { log "build failed"; tail -30 "$OUT/build.txt"; exit 1; }
mkdir -p bundle/public/plates && cp review/upgrade-1204/plates/*.mp4 review/week-1205/plates/*.mp4 bundle/public/plates/ 2>/dev/null
MOCK_SECRET=$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))'); export MOCK_SECRET
node review/server-check-1211/mock-site.mjs --port 3299 --job "$IN" --out "$OUT" > "$OUT/mock.txt" 2>&1 &
MP=$!
sleep 2
DIVAN_URL=http://127.0.0.1:3299 DIVAN_RENDER_SECRET="$MOCK_SECRET" QUIET_URL=https://video.manshur.ahura.cloud/health node worker.mjs > "$OUT/worker.txt" 2>&1
RC=$?
kill $MP 2>/dev/null
log "worker exit $RC"; cat "$OUT/mock.txt"; grep -E "gate|qa |FAIL|failed|quiet|frames|handed back|Reel 1" "$OUT/worker.txt" | head -80
[ -f "$OUT/video.mp4" ] || { log "no video came back"; tail -40 "$OUT/worker.txt"; exit 1; }
ffmpeg -hide_banner -loglevel error -y -threads 2 -i "$OUT/video.mp4" -vf scale=720:1280:flags=lanczos -c:v libx264 -preset slow -crf 23 -maxrate 2200k -bufsize 4400k -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$OUT/phone.mp4"
ffmpeg -hide_banner -loglevel error -y -threads 2 -i "$OUT/video.mp4" -vf "fps=2,scale=240:-1,tile=8x5" "$OUT/look-%02d.jpg"
{
  ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,width,height,pix_fmt,r_frame_rate -of compact "$OUT/video.mp4"
  ffmpeg -hide_banner -nostats -i "$OUT/video.mp4" -vn -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary:/,$p'
  echo "== black"; ffmpeg -hide_banner -nostats -i "$OUT/video.mp4" -vf blackdetect=d=0.1:pix_th=0.08 -an -f null - 2>&1 | grep black_ || true
  echo "== phone"; ffprobe -v error -show_entries format=duration,size -of compact "$OUT/phone.mp4"
} > "$OUT/measure.txt" 2>&1
cat "$OUT/measure.txt" | tail -25
rm -rf bundle/public/plates
ls -la "$OUT"
[ -f "$OUT/done.json" ] && exit 0 || exit 1
