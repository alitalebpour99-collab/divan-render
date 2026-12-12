// narration-1211 (Ali, 11 Dec 2026: «ویدیوی دیوان انگار همه‌اش یک ویدیو است و ربط خاصی به حرف راوی ندارد. و زیرنویس‌هاش
// را دقت کن، درست‌تر و کامل‌تر باشند»): the permanent fixes.
//  1. every clause gets its own visual beat on its word (place → camera, number → count, thing → enters, two sides → split)
//  2. a clause with no beat fails the «narration» check (before the voice is paid for)
//  3. subtitles: every said word in order, phrase lines (a number keeps its unit), lit within 80 ms; Persian digits
//  4. an AI plate plays only while its thing is said; the map comes back for places, counts and sides
//   node --import ./tests/register.mjs --test tests/narration1211.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { enrich } from "../src/storyboard/enrich.ts";
import { direct } from "../src/storyboard/director.ts";
import { storyboardChecks } from "../src/storyboard/checks.ts";
import { faText, faNumber, narrationProblems, planIntents, plateWindows, readNumber, subtitlePages, subtitleProblems } from "../src/storyboard/narration.ts";

const job = () => JSON.parse(fs.readFileSync(new URL("../review/narration-1211/divan-1205-c.json", import.meta.url), "utf8"));
const voice = () => JSON.parse(fs.readFileSync(new URL("../review/narration-1211/voice-lines.json", import.meta.url), "utf8"));
const linesOf = (v) => v.lines.map((l, i) => ({ file: `v${i}.mp3`, cue: l.cue, frames: Math.ceil((l.end - l.start) * 30), words: l.words.map((w) => ({ text: w.text, from: Math.round((w.start - l.start) * 30), frames: Math.max(1, Math.round((w.end - w.start) * 30)) })) }));
const built = () => {
  const c = enrich(job());
  return { c, sb: direct(c, linesOf(voice())) };
};

test("Persian digits everywhere on screen", () => {
  assert.equal(faText("1,288 مین، 1991"), "۱٬۲۸۸ مین، ۱۹۹۱");
  assert.equal(faText("4.5 ماه"), "۴٫۵ ماه");
  assert.equal(faNumber(1288), "۱٬۲۸۸");
  assert.equal(faNumber(4.5, 1), "۴٫۵");
});

test("numbers said in words are read with their unit and the half after it", () => {
  const w = "چهار ماه و نیم طول کشید".split(" ");
  assert.deepEqual([readNumber(w, 0).value, w[readNumber(w, 0).unitAt]], [4.5, "ماه"]);
  const x = "هزار و دویست و هشتاد و هشت مین دریایی".split(" ");
  assert.equal(readNumber(x, 0).value, 1288);
});

test("every clause of the test Reel has its visual beat on its word", () => {
  const { c, sb } = built();
  const plan = planIntents(c, sb);
  for (const cl of plan.clauses) assert.ok(plan.intents.some((x) => x.beat === cl.beat && x.clause === cl.n), `${cl.cue} «${cl.text}»`);
  const kinds = (cue) => plan.intents.filter((x) => x.cue === cue).map((x) => `${x.kind}:${x.via}`);
  assert.ok(kinds("m0").includes("place:map"), "Farsi Island: the camera flies there");
  assert.ok(kinds("n1").includes("place:map"), "Kuwait: the camera flies there");
  assert.ok(plan.intents.some((x) => x.cue === "n1" && x.kind === "number" && x.value === 1288 && x.pile === "mine"), "1,288 mines counted as a pile");
  assert.deepEqual(plan.intents.filter((x) => x.cue === "m1" && x.kind === "split").map((x) => x.text), ["سپاه", "آمریکا"]);
  const n0 = plan.intents.find((x) => x.cue === "n0" && x.kind === "number");
  assert.equal(n0.value, 4.5);
  assert.ok(Math.abs(n0.at - sb.words.find((w) => w.cue === "n0" && w.text === "چهار").at) < 1e-6, "the figure counts on «چهار»");
  const gates = storyboardChecks(c, sb).filter((x) => ["narration", "subtitles", "digits"].includes(x.id));
  assert.equal(gates.length, 3);
  for (const g of gates) assert.ok(g.ok, `${g.id}: ${g.detail}`);
});

test("a clause with nothing to show fails the «narration» check", () => {
  const c = enrich(job());
  const n0 = c.beats.find((b) => b.cue === "n0");
  n0.say = `${n0.say} بعد از آن همه چیز آرام ماند و همه به خانه رفتند.`;
  delete n0.plate;
  const bad = storyboardChecks(c, direct(c, [])).find((x) => x.id === "narration");
  assert.equal(bad.ok, false, bad.detail);
});

test("subtitles: the whole narration, phrase lines, in order, never a number cut from its unit", () => {
  const { c, sb } = built();
  const pages = subtitlePages(sb, c);
  assert.deepEqual(subtitleProblems(c, sb, pages), []);
  const shown = pages.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => w.j)));
  assert.deepEqual(shown, sb.words.map((_, j) => j));
  const lines = pages.flatMap((p) => p.lines.map((l) => l.words.map((w) => w.text).join(" ")));
  assert.ok(lines.includes("چهار ماه و نیم طول کشید."), lines.join(" / "));
  assert.ok(lines.every((l) => l.length <= 38), "a line fits the band");
  assert.ok(lines.some((l) => l.startsWith("اگر تصمیم با تو بود")), "the question is subtitled too");
  // a dropped word fails
  const broken = pages.map((p) => ({ ...p, lines: p.lines.map((l) => ({ words: l.words.filter((w) => w.text !== "بریجتون") })) }));
  assert.ok(subtitleProblems(c, sb, broken).some((x) => x.includes("never shown")));
});

test("an AI plate plays only while its thing is said; places, counts and sides are the map's", () => {
  const { c, sb } = built();
  const plan = planIntents(c, sb);
  const w = plateWindows(c, sb, plan.intents);
  const m0 = c.beats.findIndex((b) => b.cue === "m0");
  const farsi = plan.intents.find((x) => x.kind === "place" && x.cue === "m0");
  assert.ok(w.get(m0).length >= 2, "tanker, then the mine: two windows");
  assert.ok(w.get(m0).every(([a, z]) => farsi.at < a || farsi.at >= z), "the plate is off when Farsi Island is named");
  assert.deepEqual(w.get(c.beats.findIndex((b) => b.cue === "n1")), [], "the count of mines is drawn on the map, not over a tanker column");
});

test("a counted pile that finishes before the next said beat carries a hold-motion, or the plan fails", () => {
  const { c, sb } = built();
  const plan = planIntents(c, sb);
  const pile = plan.intents.find((x) => x.pile);
  assert.ok(pile, "the 1,288 mines are a pile");
  assert.equal(pile.hold, "sweep-drift");
  assert.ok(pile.foundAt > pile.at + 1.2, "«پیدا» comes after the count ends: the sweep fills that gap");
  assert.deepEqual(narrationProblems(c, sb, plan), []);
  // the same plan without the hold-motion is refused before any paid step (render 3 held 18.4-21.4 s like this)
  const bare = { ...plan, intents: plan.intents.map((x) => (x === pile ? { ...x, hold: undefined } : x)) };
  assert.ok(narrationProblems(c, sb, bare).some((m) => /no hold-motion/.test(m)), "a still pile must fail");
});
