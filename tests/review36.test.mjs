// Review of #36 (4 Dec 2026): two fixes on the «10/10» branch.
//  1. actProblems never crashes: a beat with an object but no shot is reported, not read at shots[-1].
//  2. The 30–40 s rule is told to the writers (lengthBrief in their prompts), measured on the draft (draftLength),
//     sent back once with the overshoot (lengthRetry), and refused in plain words with the seconds (lengthProblem,
//     TOO_LONG for the site's render failure).
//   node --import ./tests/register.mjs --test tests/review36.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { enrich } from "../src/storyboard/enrich.ts";
import { direct } from "../src/storyboard/director.ts";
import { fromDecision } from "../src/storyboard/fromDecision.ts";
import { actProblems, actsOf } from "../src/storyboard/acts.ts";
import { LENGTH, TOO_LONG, lengthBrief, lengthProblem, lengthRetry, storyboardChecks } from "../src/storyboard/checks.ts";
import { draftLength, draftSeconds, paceLines } from "../src/storyboard/draftLength.ts";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../samples/${name}.json`, import.meta.url), "utf8"));
const contentOf = (p) => enrich(p.engine === "storyboard" ? p : fromDecision(p));
const src = (rel) => fs.readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

test("actProblems reports a beat with an object but no shot instead of crashing", () => {
  const c = contentOf(read("divan-desk"));
  const sb = direct(c, []);
  const road = c.beats.findIndex((b) => b.kind === "road");
  assert.ok(road > 0, "the desk sample has a road beat");
  const cut = { ...sb, shots: sb.shots.filter((s) => s.beat !== road) };
  let out;
  assert.doesNotThrow(() => (out = actProblems(c, cut, actsOf(c, cut))));
  assert.ok(out.some((p) => p.includes(`beat ${road}`) && p.includes("no shot")), out.join("; "));
  // and the storyboard checks around it do not crash either: the acts check fails with that reason
  const acts = storyboardChecks(c, cut).find((x) => x.id === "acts");
  assert.equal(acts.ok, false);
  // an empty storyboard: every object beat is reported, nothing throws
  assert.doesNotThrow(() => actProblems(c, { ...sb, shots: [], words: [] }, []));
});

test("the writers are told the length: 30 to 40 s and a letter budget, in both prompts", () => {
  const brief = lengthBrief();
  assert.match(brief, /30 to 40 seconds/);
  const [least, most] = brief.match(/about (\d+) to (\d+) letters/).slice(1).map(Number);
  assert.ok(least > 200 && most > least && most < 600, brief);
  assert.match(src("lib/agents/maps.ts"), /\$\{lengthBrief\(\)\}/, "the map writer's system prompt carries the length");
  assert.doesNotMatch(src("lib/agents/maps.ts"), /30 to 90 seconds/, "the old 30–90 s line is gone");
  assert.ok(src("lib/agents/decision.ts").includes("system: `${SYSTEM[variant]}\\n${lengthBrief()}`"), "every decision variant carries the length");
});

test("a long draft is measured and sent back once with its overshoot; a second miss is refused in plain words", async () => {
  // at the narrator's measured pace the short samples fit, and the long ones are caught BEFORE a voice is paid for:
  // divan-desk (413 letters) measured 37.1 s on guessed words and runs about 46 s once voiced
  // (divan-strait fits at Sara's 10 letters a second, which the Gemini take is brought to as well: voice-gemini.ts paced)
  const { LETTERS_PER_SECOND } = await import("../src/storyboard/checks.ts");
  for (const n of LETTERS_PER_SECOND >= 10 ? ["divan-number", "divan-strait"] : ["divan-number"]) assert.equal(draftLength(read(n)).problem, null, n);
  for (const n of ["divan-desk", "divan-abqaiq", "divan-table3"]) assert.ok(draftLength(read(n)).seconds > LENGTH.reels[1], n);
  // the desk sample with its road lines said twice: over 40 s
  const p = read("divan-desk");
  const long = { ...p, beats: p.beats.map((b) => (b.kind === "road" ? { ...b, say: `${b.say} ${b.say}` } : b)) };
  const len = draftLength(long);
  assert.ok(len.seconds > LENGTH.reels[1], `${len.seconds}`);
  assert.ok(len.problem && /over the 40 s limit/.test(len.problem.detail), JSON.stringify(len.problem));
  const note = lengthRetry(len.seconds);
  assert.match(note, new RegExp(`ABOUT ${len.seconds.toFixed(1)} s`));
  assert.match(note, /by 40 s/);
  assert.match(note, /cut about \d+ letters/);
  // the owner's words: the seconds in Persian digits, and the site knows them for what they are
  assert.ok(TOO_LONG.test(len.problem.fa), len.problem.fa);
  assert.match(len.problem.fa, /[۰-۹]/);
  const lc = contentOf(long);
  const fail = storyboardChecks(lc, direct(lc, paceLines(lc))).find((x) => x.id === "length");
  assert.equal(fail.ok, false);
  assert.equal(fail.fa, len.problem.fa);
  // a short one is never refused: the director holds its question to 30 s
  assert.ok(draftSeconds(read("divan-number")) >= LENGTH.reels[0] - 0.05);
  assert.equal(TOO_LONG.test(lengthProblem(29).fa), false, "a short Reel is not a «too long» refusal");
});

test("the site frees the slot of a Reel refused for its length instead of three identical tries", () => {
  const run = src("lib/social/run.ts");
  assert.match(run, /if \(TOO_LONG\.test\(reason\)\)/);
  assert.match(run, /freeSlot\(failed\)/);
});

test("the site's voice keeps as many letters as the brief asks for (it dropped every line past 270)", async () => {
  const { narrationLetters, LETTERS_PER_SECOND } = await import("../src/storyboard/checks.ts");
  const { most } = narrationLetters();
  // 34 s of voice at the narrator's pace: 340 letters (Sara, and the paced Gemini take); never back to 270
  assert.ok(most >= Math.round(34 * LETTERS_PER_SECOND) && most > 270, `${most}`);
  assert.match(lengthBrief(), new RegExp(`never more than ${most}`));
  assert.match(src("lib/social/voice.ts"), /DECISION_NARRATION_MAX = narrationLetters\(\)\.most/);
});

test("a pause in the real voice no longer leaves a cut mid-silence (the sync check refused the voiced test Reel)", async () => {
  const { cutBeat } = await import("../src/storyboard/director.ts");
  // constant-set-1212: shots of 2.5-4 s (75-120 frames). 9.6 s, three views; no word within 10 frames of the even cuts
  // (96, 192): the voice pauses after frame 75
  const words = [0, 25, 50, 75, 112, 140, 170, 205, 230, 260];
  const cuts = cutBeat(0, 288, words, 3);
  const ends = [...cuts.slice(1), 288];
  cuts.forEach((c, i) => assert.ok(ends[i] - c >= 75 && ends[i] - c <= 120, `shot ${i} ${ends[i] - c} frames`));
  for (const c of cuts.slice(1)) assert.ok(words.some((w) => Math.abs(w - c) <= 6), `cut ${c} is not on a word`);
  // a beat whose words are near the even cuts is cut exactly there
  assert.deepEqual(cutBeat(0, 288, [0, 40, 96, 140, 192, 230], 3), [0, 96, 192]);
  // a map beat never gets a shot more than it asked for
  assert.ok(cutBeat(0, 288, words, 3, false).length <= 3);
});
