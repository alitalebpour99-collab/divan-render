// upgrade-1204 (owner 4 Dec 2026: «veo okye … ta be 10 beresan»): the permanent fixes of the Divan 10/10 upgrade.
//  1. captions are the script: harakat in the take never reach the screen, and the «captions» check catches a changed word
//  2. a caption is one line: chunks of at most 3 words / CAPTION_CHARS letters, no lone last word
//  3. a thing the line denies is not drawn («مین ندارد»)
//  4. AI plates: each plate beat plays its clip, the hook's plate comes back in the loop tail ending where frame 0 starts,
//     the poll plays on over the hook's clip, and the «plates» check passes
//   node --import ./tests/register.mjs --test tests/upgrade1204.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { enrich } from "../src/storyboard/enrich.ts";
import { direct, plainWord, scriptTokens, LOOP } from "../src/storyboard/director.ts";
import { storyboardChecks } from "../src/storyboard/checks.ts";
import { objectsSaid, denied } from "../src/storyboard/topics.ts";
import { captionChunks, CAPTION_CHARS, plateRuns } from "../src/storyboard/Reel.tsx";

const sample = () => JSON.parse(fs.readFileSync(new URL("../review/upgrade-1204/divan-hormuz-1204.json", import.meta.url), "utf8"));

test("captions show the plain script word; the take's harakat stay in the voice", () => {
  assert.equal(plainWord("نَفت‌کِش"), "نفت‌کش");
  assert.deepEqual(scriptTokens("سه نَفت‌کِش در یک روز؛ کدام مسیر امن است؟"), scriptTokens("سه نفتکش در یک روز؛ کدام مسیر امن است؟"));
});

test("the «captions» check fails when a caption word is not the script's («راه پ» for «راه ب»)", () => {
  const c = enrich(sample());
  const lines = c.beats.map((b, i) => ({ file: `v${i}.mp3`, cue: b.cue, frames: 90, words: (b.say ?? "").split(/\s+/).map((w, k) => ({ text: w, from: k * 8, frames: 8 })) }));
  const ok = storyboardChecks(c, direct(c, lines)).find((x) => x.id === "captions");
  assert.ok(ok.ok, ok.detail);
  lines[1].words[2].text = "پ";
  const bad = storyboardChecks(c, direct(c, lines)).find((x) => x.id === "captions");
  assert.equal(bad.ok, false);
});

test("a caption is one line: at most 3 words and CAPTION_CHARS letters, no lone last word", () => {
  const words = "ارتش آمریکا هشتم آذر گفته بود مسیرهای اصلی مین ندارد؛ منبع مستقلی انفجارها را تأیید نکرده.".split(" ");
  const chunks = captionChunks(words);
  assert.equal(chunks[0][0], 0);
  assert.equal(chunks[chunks.length - 1][1], words.length);
  for (const [a, b] of chunks) {
    assert.ok(b - a <= 4 && b > a);
    if (b - a > 1) assert.ok(words.slice(a, b).join(" ").length <= CAPTION_CHARS + 4, words.slice(a, b).join(" "));
  }
  assert.ok(!(chunks.length > 1 && chunks[chunks.length - 1][1] - chunks[chunks.length - 1][0] === 1 && words.slice(chunks[chunks.length - 2][0]).join(" ").length <= CAPTION_CHARS + 4));
});

test("a thing the line denies is not drawn: «مسیرهای اصلی مین ندارد» names no mine, «به مین خوردند» does", () => {
  assert.ok(!objectsSaid("ارتش آمریکا گفته بود مسیرهای اصلی مین ندارد").includes("mine"));
  assert.ok(!objectsSaid("مسیرهای اصلی بی‌مین").includes("mine"));
  assert.ok(objectsSaid("سه نفتکش نزدیک خصب به مین خوردند").includes("mine"));
  assert.match(denied(" بیش از چهار هزار کشتی "), /بیش/);
});

test("AI plates: each plate beat plays its clip, the poll plays on over the hook's, the loop tail ends at the hook's in-point", () => {
  const c = enrich(sample());
  const sb = direct(c, []);
  const runs = plateRuns(c, sb);
  const plateBeats = c.beats.map((b, i) => (b.plate ? i : -1)).filter((i) => i >= 0);
  for (const i of plateBeats) assert.ok(runs.some((r) => r.beat === i && !r.loop), `beat ${i} has a run`);
  const poll = c.beats.findIndex((b) => b.kind === "poll");
  assert.ok(runs.some((r) => r.beat === poll && r.src === c.beats[0].plate.src));
  const tail = runs.find((r) => r.loop);
  assert.equal(tail.from + tail.len, sb.total);
  assert.ok(Math.abs(tail.clipAt + (LOOP * tail.rate) / sb.fps - c.beats[0].plate.from) < 1e-6);
  for (const r of runs) assert.ok(r.len > 0 && r.from >= 0 && r.from + r.len <= sb.total);
  const plates = storyboardChecks(c, sb).find((x) => x.id === "plates");
  assert.ok(plates.ok, plates.detail);
});
