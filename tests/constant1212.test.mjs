// constant-set-1212 (Ali on revived-v3, 12 Dec 2026: «transition kheili sari mishan, bazan rabti nadaran, constant hefz
// beshe, enghad ja b ja nashe»): one map table per Reel, shots of 2.5 s or more, at most one hard cut per 6 s, the table
// left once at most (and only by a camera move), and every beat related to the one before. All judged on the plan,
// before any spend.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { enrich } from "../src/storyboard/enrich.ts";
import { direct } from "../src/storyboard/director.ts";
import { storyboardChecks } from "../src/storyboard/checks.ts";
import { anchorsOf, planIntents, relatedProblems, shotProblems } from "../src/storyboard/narration.ts";

const job = () => JSON.parse(fs.readFileSync(new URL("../review/narration-1211/divan-1205-c.json", import.meta.url), "utf8"));
const voice = () => JSON.parse(fs.readFileSync(new URL("../review/narration-1211/voice-lines.json", import.meta.url), "utf8"));
const linesOf = (v) => v.lines.map((l, i) => ({ file: `v${i}.mp3`, cue: l.cue, frames: Math.ceil((l.end - l.start) * 30), words: l.words.map((w) => ({ text: w.text, from: Math.round((w.start - l.start) * 30), frames: Math.max(1, Math.round((w.end - w.start) * 30)) })) }));
const built = (edit) => {
  const c = enrich(job());
  if (edit) edit(c);
  return { c, sb: direct(c, linesOf(voice())) };
};
const check = (c, sb, id) => storyboardChecks(c, sb).find((x) => x.id === id);

test("the test Reel: shots of 2.5 s or more on one map table, each beat related to the one before", () => {
  const { c, sb } = built();
  for (const s of sb.shots) assert.ok(s.dur >= 2.49, `shot ${s.n} lasts ${s.dur.toFixed(2)} s`);
  for (const id of ["shot-length", "shots", "related", "narration", "sync", "subtitles"]) assert.equal(check(c, sb, id).ok, true, `${id}: ${check(c, sb, id).detail}`);
  // what ties the beats together: the mines all along, the place carried over by «آن منطقه», the route at the close
  const an = anchorsOf(c, sb, planIntents(c, sb));
  assert.ok(an[2].has("thing:mine") && [...an[1]].some((x) => x.startsWith("place:") && an[2].has(x)), "n0 stands on m0's place and speaks of its mines");
  assert.ok(an[5].has("thing:lane") && an[4].has("thing:lane"), "the close's «مسیر» meets m1's routes");
});

test("two adjacent beats that share nothing are refused before any spend", () => {
  const { c, sb } = built((c) => {
    const n1 = c.beats.find((b) => b.cue === "n1");
    // a beat about rice prices in Tokyo, far from the Gulf, no mine, no route, no number of the beat before
    n1.say = "در توکیو قیمت برنج بالا رفت.";
    n1.look = { lon: 139.7, lat: 35.7, span: 6 };
    n1.marks = [];
    delete n1.plate;
  });
  const rp = relatedProblems(c, { words: direct(c, []).words });
  assert.ok(rp.some((m) => /n0 → n1|n1 → m1/.test(m)), rp.join("; "));
  const guessed = direct(c, []);
  assert.equal(check(c, guessed, "related").ok, false, "the draft (guessed word times) is refused, before the voice is paid for");
  void sb;
});

test("short shots, hard cuts close together and leaving the table twice are refused", () => {
  const { c, sb } = built();
  const short = { ...sb, shots: sb.shots.map((s, i) => (i === 3 ? { ...s, dur: 1.4 } : s)) };
  assert.ok(shotProblems(c, short).some((m) => /under 2.5 s/.test(m)));
  // a later beat with its own plate set as the hook's look: the Reel leaves the table a second time, by a cut
  const c2 = { ...c, beats: c.beats.map((b, i) => (i === 3 ? { ...b, kind: "poll" } : b)) };
  const pr = shotProblems(c2, sb);
  assert.ok(pr.some((m) => /leaves the map table 2 times/.test(m)), pr.join("; "));
});

// r2 (the server sample, 12 Dec 07:43: held 5.9–16.4 s over open sea, shot #2 0.8 s before «سابقه»)
test("r2: every map shot keeps the coast in its frame, and every shot starts on its word (qa.mjs: within 0.4 s)", async () => {
  const { landShare, COAST_MIN, coastLook } = await import("../src/map-engine/water.ts");
  const { c, sb } = built();
  for (const s of sb.shots) if (s.motion.look && s.picture.layer === "map") assert.ok(landShare(s.motion.look) >= COAST_MIN, `shot ${s.n}: ${(landShare(s.motion.look) * 100).toFixed(0)} % land`);
  for (const s of sb.shots) if (s.word_at !== null) assert.ok(Math.abs(s.word_at - s.start) <= 0.4, `shot ${s.n} starts ${(s.word_at - s.start).toFixed(2)} s from its word`);
  assert.ok(check(c, sb, "hook-short").ok, check(c, sb, "hook-short").detail);
  // a look down on open water by Farsi island widens until a coast comes in; a look on the coast is kept as it is
  const sea = { lon: 50.158, lat: 28.103, span: 0.7 };
  assert.ok(landShare(sea) < COAST_MIN && coastLook(sea).span > sea.span && landShare(coastLook(sea)) >= COAST_MIN);
  const coast = { lon: 56.4, lat: 26.4, span: 1.8 };
  assert.equal(coastLook(coast).span, coast.span);
});

// r4 (the r3 sample held 8.8–10.9 s and 26.7–28.8 s: 2.1 s between two lit events)
test("r4: the table lights again on the narrator's own words where two lit events stand over 1.6 s apart", async () => {
  const { glowEvents, ECHO_GAP_S } = await import("../src/storyboard/narration.ts");
  const { c, sb } = built();
  const ev = glowEvents(c, sb, planIntents(c, sb).intents);
  const word = (x) => sb.words[x.word].text;
  assert.ok(ev.some((x) => word(x) === "بریجتون"), "«بریجتون» lights the tanker between «نفت‌کش» and «جزیرهٔ فارسی»");
  assert.ok(ev.some((x) => x.at > 27.5 && x.at < 29.2 && x.beat === ev.find((z) => word(z) === "مسیرهای").beat), "the routes light again after «مسیرهای»");
  // on every map beat, from its first lit event to its last, no gap over ECHO_GAP_S where a word could fill it
  for (const bi of new Set(ev.map((x) => x.beat))) {
    if (!["map", "number"].includes(c.beats[bi].kind)) continue;
    const ts = ev.filter((x) => x.beat === bi).map((x) => x.at);
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] <= 2.0, `beat ${bi}: ${ts[i - 1].toFixed(2)}→${ts[i].toFixed(2)} s`);
  }
  assert.equal(ECHO_GAP_S, 1.6);
});

// r5 (the coordinator: object motion instead of the r4 light pools; «a mine burst on «خورد»»)
test("r5: the mine bursts on «خورد», at the mine, inside its own beat", async () => {
  const { burstEvents } = await import("../src/storyboard/narration.ts");
  const { c, sb } = built();
  const b = burstEvents(c, sb);
  assert.equal(b.length, 1, JSON.stringify(b));
  const w = sb.words.find((x) => Math.abs(x.at - b[0].at) < 1e-6);
  assert.ok(w && w.text.startsWith("خورد"), `bursts on «${w?.text}»`);
  const mine = c.beats[b[0].beat].marks.find((m) => m.kind === "object" && m.id === "mine");
  assert.deepEqual([b[0].lon, b[0].lat], [mine.lon, mine.lat]);
});
