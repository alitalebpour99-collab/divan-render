#!/usr/bin/env bash
# upgrade-1204 sample Reel (4 Dec 2026, owner «veo okye … ta be 10 beresan»): ONE voiced Reel with three Veo plates,
# rendered on ahura-render-worker (job «divan-test», by hand only). Nothing is sent to the site, posted, scheduled or queued.
# Run from video/ after `deps`. The plates (review/upgrade-1204/plates/*.mp4) live on the test branch only.
# Results: /data/cache/out/divan-test/<round>/ (R3 secret).
set -uo pipefail
T=review/upgrade-1204
ROUND=$(tr -cd 'a-z0-9-' < $T/round)
OUT=/data/cache/out/divan-test/$ROUND
rm -rf "$OUT"; mkdir -p "$OUT"
log() { echo "[divan-upgrade] $*"; }
log "round $ROUND, commit $(cat ../.ahura-sha 2>/dev/null || echo ?)"
timeout 900 node --no-warnings --import ./tests/register.mjs --test --test-reporter=tap tests/*.test.mjs > "$OUT/tests.txt" 2>&1
log "tests: $(grep -E '^# (tests|pass|fail)' "$OUT/tests.txt" | tr '\n' ' ')"
grep -E "^not ok" "$OUT/tests.txt" | head -20
node build.mjs > "$OUT/build.txt" 2>&1 || { log "build failed"; tail -30 "$OUT/build.txt"; exit 1; }
mkdir -p bundle/public/plates out && cp $T/plates/*.mp4 bundle/public/plates/ 2>/dev/null; ls -la bundle/public/plates
export DIVAN_GATE=warn
# a plate whose clip is not on the branch yet is left out of this round (the beat shows its code picture instead)
node -e 'const fs=require("fs");const c=JSON.parse(fs.readFileSync(process.argv[1]));for(const b of c.beats)if(b.plate&&!fs.existsSync("bundle/public/"+b.plate.src)){console.log("[divan-upgrade] no clip, plate left out:",b.plate.src);delete b.plate}fs.writeFileSync("out-props.json",JSON.stringify(c))' "$T/divan-hormuz-1204.json"
node render.mjs decision --props out-props.json --voice "$T/voice.json" --bundle bundle --out reel > "$OUT/render.txt" 2>&1
RC=$?
log "render exit $RC"; grep -E "gate|qa |wrote|FAIL|voice |loud|LUFS|Error|error" "$OUT/render.txt" | head -80
[ -f out/reel.mp4 ] || { log "no video"; tail -40 "$OUT/render.txt"; exit 1; }
cp out/reel.mp4 "$OUT/master.mp4"
for f in out/reel.gate.json out/reel.qa.json out/reel.storyboard.json; do [ -f "$f" ] && cp "$f" "$OUT/$(basename "$f" | sed 's/^reel\.//')"; done
node render.mjs cover --props "$T/divan-hormuz-1204.cover.json" --still 0 --bundle bundle --out cover > "$OUT/cover.txt" 2>&1 || log "cover failed"
[ -f out/cover-0000.png ] && ffmpeg -hide_banner -loglevel error -y -i out/cover-0000.png -q:v 3 "$OUT/cover.jpg"
ffmpeg -hide_banner -loglevel error -y -threads 2 -i out/reel.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -preset slow -crf 23 -maxrate 2200k -bufsize 4400k -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$OUT/phone.mp4"
ffmpeg -hide_banner -loglevel error -y -threads 2 -i out/reel.mp4 -vf "fps=2,scale=240:-1,tile=8x5" "$OUT/sheet-%02d.jpg"
ffmpeg -hide_banner -loglevel error -y -i out/reel.mp4 -vn -ac 1 -ar 16000 -b:a 64k "$OUT/mix.mp3"
{
  ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,sample_rate,channels -of compact out/reel.mp4
  ffmpeg -hide_banner -nostats -i out/reel.mp4 -vn -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary:/,$p'
  echo "== silences (-45 dB, 0.6 s)"; ffmpeg -hide_banner -nostats -i out/reel.mp4 -vn -af silencedetect=n=-45dB:d=0.6 -f null - 2>&1 | grep silence_ || true
  echo "== black"; ffmpeg -hide_banner -nostats -i out/reel.mp4 -vf blackdetect=d=0.1:pix_th=0.08 -an -f null - 2>&1 | grep black_ || true
  echo "== phone"; ffprobe -v error -show_entries format=duration,size -of compact "$OUT/phone.mp4"
} > "$OUT/measure.txt" 2>&1
tail -25 "$OUT/measure.txt"
rm -rf out-props.json out/reel* out/cover* bundle/public/music-reel.wav bundle/public/plates
ls -la "$OUT"
exit $RC
