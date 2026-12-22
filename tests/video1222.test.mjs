// video-1222 (Reel 210 «تصمیم امروز», refused 22 Dec 2026 04:05Z after its voice was paid for): the engine causes, fixed.
//  1. the caption shows a road's letter («ج») where the narrator says its name («جیم»)
//  2. a cut never falls off its word: no word start near the even cut → the widest legal word, else no cut
//  3. a beat's views that lost their shot under constant-set-1212 (a road's cost and source) come inside the shot, on words
//  4. the gate runs on the draft before the voice (draftChecks): Reel 210's 4 s hook line is caught there
//   node --import ./tests/register.mjs --test tests/video1222.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fromDecision } from "../src/storyboard/fromDecision.ts";
import { enrich } from "../src/storyboard/enrich.ts";
import { cutBeat, direct, shownWord } from "../src/storyboard/director.ts";
import { storyboardChecks } from "../src/storyboard/checks.ts";
import { faContent } from "../src/storyboard/narration.ts";
import { draftChecks } from "../src/storyboard/draftLength.ts";

const props = () => JSON.parse(fs.readFileSync(new URL("../review/video-1222/reel210-props.json", import.meta.url), "utf8"));
const take = () => JSON.parse(fs.readFileSync(new URL("../review/video-1222/reel210-lines.json", import.meta.url), "utf8"));
// the take's lines as the worker cuts them, words spread by their letters over each line
const linesOf = (L) => L.map((l, i) => {
  const ws = l.text.split(/\s+/).filter(Boolean);
  const tot = ws.reduce((n, w) => n + w.length + 1, 0);
  const F = (l.end - l.start) * 30;
  let a = 0;
  return { file: `v${i}.mp3`, cue: l.cue, frames: Math.ceil(F), words: ws.map((w) => { const o = { text: w, from: Math.round(a), frames: Math.max(1, Math.round((F * (w.length + 1)) / tot)) }; a += (F * (w.length + 1)) / tot; return o; }) };
});

test("the caption writes the road's letter the narrator says by name", () => {
  assert.equal(shownWord("جیم:"), "ج:");
  assert.equal(shownWord("بِ:"), "ب:");
  assert.equal(shownWord("جیمز"), "جیمز");
});

test("Reel 210 with its real take: captions, subtitles, narration and sync pass; only its long hook line fails", () => {
  const c = faContent(enrich(fromDecision(props())));
  const sb = direct(c, linesOf(take()));
  const failed = storyboardChecks(c, sb).filter((x) => !x.ok);
  assert.deepEqual(failed.map((x) => x.id), ["hook-short"], failed.map((x) => x.detail).join("; "));
  // the roads' cost and source come inside their shot, on a word
  const roads = sb.shots.filter((s) => c.beats[s.beat].kind === "road");
  assert.ok(roads.every((s) => (s.viewAt ?? []).length >= 1), "every road shot brings its next views");
  for (const s of roads) for (const t of s.viewAt ?? []) assert.ok(sb.words.some((w) => Math.abs(w.at - t) < 0.02) || t > Math.max(...sb.words.filter((w) => w.cue === c.beats[s.beat].cue).map((w) => w.end)), `view at ${t} is on a word`);
});

test("the draft check catches Reel 210's hook before any voice", () => {
  assert.ok(draftChecks(props()).some((x) => x.id === "hook-short"));
});

test("a cut with no word near its even frame lands on the widest legal word, or is not made", () => {
  // 6 s beat, words only at 0.2 s and 4.6 s: the even cut (3 s) has no word within 1 s → no cut, one shot of 6 s is refused
  // by shot-length elsewhere; here: a 4.5 s beat with words at 0.1 s and 3.4 s cuts at 3.4 s (on the word), never at 2.25 s
  const cuts = cutBeat(0, 135, [3, 102], 2, true);
  assert.ok(cuts.every((x, i) => i === 0 || [3, 102, 104, 106].includes(x)), JSON.stringify(cuts));
});
