// «10/10» (the owner, 3 Dec 2026): the map only for a geographic topic, in LCC, checked against geoBoundaries; the desk
// objects act on their narrated word (±0.3 s) with a sound; every Reel 30–40 s; a designed cover with a question; the
// signature seal on the poll.
//   node --import ./tests/register.mjs --test tests/tenten.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { geoOrthographic, geoProjection } from "d3-geo";
import { enrich } from "../src/storyboard/enrich.ts";
import { direct, REEL_SECONDS } from "../src/storyboard/director.ts";
import { fromDecision } from "../src/storyboard/fromDecision.ts";
import { storyboardChecks } from "../src/storyboard/checks.ts";
import { actsOf, actProblems, isGeographic, propOfText, levelOf, ACT_TOLERANCE_S, MAX_STILL } from "../src/storyboard/acts.ts";
import { coverQuestion, coverProblems } from "../src/storyboard/cover.ts";
import { blendRaw, lccWeight, lccParallels } from "../src/map-engine/projection.ts";
import { placeRow, outlineGaps } from "../scripts/overlay-check-lib.mjs";

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../samples/${name}.json`, import.meta.url), "utf8"));
const build = (name) => {
  const p = read(name);
  const c = enrich(p.engine === "storyboard" ? p : fromDecision(p));
  return { c, sb: direct(c, p.voiceIn ?? []) };
};
const MAP = ["divan-strait", "divan-abqaiq", "divan-table3", "divan-today"];
const DESK = ["divan-desk", "divan-number"];
const ALL = [...MAP, ...DESK];
const built = Object.fromEntries(ALL.map((n) => [n, build(n)]));

test("a map only when the topic is geographic: the four map topics keep it, the money topics go to the desk", () => {
  for (const n of MAP) assert.equal(isGeographic(built[n].c), true, `${n} lost its map`);
  for (const n of DESK) {
    assert.equal(isGeographic(built[n].c), false, `${n} drew a map for a money topic`);
    assert.equal(built[n].c.room, "desk");
  }
});

test("every Reel is 30–40 seconds", () => {
  for (const n of ALL) {
    const s = built[n].sb.total / built[n].sb.fps;
    assert.ok(s >= REEL_SECONDS[0] - 0.05 && s <= REEL_SECONDS[1] + 0.05, `${n}: ${s.toFixed(2)} s`);
  }
});

test("every act starts on its word (±0.3 s), has a sound, and no object stands still over 1.5 s", () => {
  for (const n of ALL) {
    const { c, sb } = built[n];
    const acts = actsOf(c, sb);
    for (const a of acts) {
      if (a.word) assert.ok(Math.abs(a.frame / sb.fps - a.word_at) <= ACT_TOLERANCE_S, `${n}: ${a.prop} ${a.verb} off its word «${a.word}»`);
      assert.ok(a.sfx, `${n}: ${a.prop} ${a.verb} is silent`);
    }
    assert.deepEqual(actProblems(c, sb, acts), [], n);
    assert.equal(MAX_STILL, 45);
  }
});

test("the desk Reels: big objects that act, the seal on the poll", () => {
  for (const n of DESK) {
    const { c, sb } = built[n];
    const acts = actsOf(c, sb);
    const props = new Set(acts.map((a) => a.prop));
    assert.ok(props.has("banknotes"), `${n}: no banknotes (${[...props]})`);
    assert.ok(acts.some((a) => a.verb === "rise" || a.verb === "fall"), `${n}: the objects never change`);
    const poll = c.beats.findIndex((b) => b.kind === "poll");
    if (poll >= 0) assert.ok(acts.some((a) => a.prop === "seal" && a.verb === "stamp" && a.beat === poll), `${n}: no seal on the poll`);
  }
  // the desk decision has its gauge and a wallet among its roads
  const props = new Set(actsOf(built["divan-desk"].c, built["divan-desk"].sb).map((a) => a.prop));
  assert.ok(props.has("gauge"), "divan-desk: no gauge");
});

test("the storyboard checks pass on every sample, the new ones included", () => {
  for (const n of ALL) {
    const bad = storyboardChecks(built[n].c, built[n].sb).filter((x) => !x.ok && x.level !== "info");
    assert.deepEqual(bad.map((x) => `${x.id}: ${x.detail}`), [], n);
  }
});

test("the objects' words: a figure goes up and down, a price rise empties the wallet", () => {
  assert.equal(propOfText("دلار ۲۶۴ هزار تومانی"), "banknotes");
  assert.equal(propOfText("صادرات نفت کم شد"), "barrel");
  assert.equal(levelOf([{ verb: "rise", t: 3 }, { verb: "rise", t: 1 }], 3).level, 5);
  assert.equal(levelOf([{ verb: "fall", t: 3 }, { verb: "fall", t: 2 }, { verb: "fall", t: 1 }, { verb: "fall", t: 0 }], 3).level, 0);
});

test("projection: orthographic at 60° and wider, LCC at 35° and closer, a smooth blend between", () => {
  assert.equal(lccWeight(90), 0);
  assert.equal(lccWeight(60), 0);
  assert.equal(lccWeight(35), 1);
  assert.equal(lccWeight(10), 1);
  const mid = lccWeight(47.5);
  assert.ok(mid > 0.4 && mid < 0.6, String(mid));
  const [a, b] = lccParallels(32, 24);
  assert.ok(a < 32 && b > 32 && a > 0, `${a} ${b}`);
  const [c, d] = lccParallels(1, 30);
  assert.ok(c * d > 0, "both parallels on one side of the equator");
});

test("projection: w = 0 is the orthographic picture, the inverse returns the point, the roll is kept", () => {
  const look = { lon: 54, lat: 32, roll: 0 };
  const ortho = geoOrthographic().rotate([-look.lon, -look.lat, 0]).scale(500).translate([0, 0]);
  const zero = geoProjection(blendRaw(look.lon, look.lat, 0, 0)).rotate([-look.lon, -look.lat, 0]).scale(500).translate([0, 0]);
  for (const p of [[54, 32], [56.4, 26.4], [44.4, 33.3], [60, 36]]) {
    const u = ortho(p);
    const v = zero(p);
    assert.ok(Math.hypot(u[0] - v[0], u[1] - v[1]) < 1e-6, `w=0 moved ${p}`);
  }
  for (const roll of [0, 12]) {
    const lcc = geoProjection(blendRaw(look.lon, look.lat, roll, 1)).rotate([-look.lon, -look.lat, roll]).scale(500).translate([0, 0]);
    // the centre stays at the centre
    const c0 = lcc([look.lon, look.lat]);
    assert.ok(Math.hypot(c0[0], c0[1]) < 1e-6, `centre moved (roll ${roll})`);
    for (const p of [[56.4, 26.4], [44.4, 33.3], [60, 36]]) {
      const back = lcc.invert(lcc(p));
      assert.ok(Math.hypot(back[0] - p[0], back[1] - p[1]) < 1e-6, `invert ${p} (roll ${roll}): ${back}`);
    }
    // north is up when there is no roll: a point due north is straight above the centre
    if (!roll) {
      const n = lcc([look.lon, look.lat + 3]);
      assert.ok(Math.abs(n[0]) < 1e-6 && n[1] < 0, `north ${n}`);
    }
  }
  // the LCC keeps shapes: a small square near the centre stays square (conformal)
  const lcc = geoProjection(blendRaw(54, 32, 0, 1)).rotate([-54, -32, 0]).scale(500).translate([0, 0]);
  const o = lcc([58, 28]);
  const e = lcc([58.01, 28]);
  const nn = lcc([58, 28.01]);
  const ex = Math.hypot(e[0] - o[0], e[1] - o[1]) / Math.cos((28 * Math.PI) / 180);
  const ny = Math.hypot(nn[0] - o[0], nn[1] - o[1]);
  assert.ok(Math.abs(ex / ny - 1) < 1e-3, `not conformal: ${ex / ny}`);
});

test("the overlay check: geoBoundaries and Natural Earth agree on Iran and its land borders", () => {
  const [iran] = outlineGaps(["IRN"]);
  assert.ok(iran.ok, JSON.stringify(iran));
  assert.ok(iran.border.p95 <= 15 && iran.p95 <= 15, JSON.stringify(iran));
  assert.ok(placeRow("t", "تهران", 51.39, 35.69).ok && placeRow("t", "تهران", 51.39, 35.69).gb === "IRN");
  assert.equal(placeRow("b", "بغداد", 44.36, 33.31).gb, "IRQ");
  assert.equal(placeRow("g", "خلیج فارس", 51.6, 27.1).gb, "sea");
});

test("covers ask a question, never from frame 0", () => {
  assert.equal(coverQuestion({ big: "نفت چطور برود؟" }), "نفت چطور برود؟");
  assert.equal(coverQuestion({ question: "تنگه امن است?", big: "x" }), "تنگه امن است؟");
  assert.equal(coverQuestion({ question: "یک پرسش بسیار بسیار بلند که از نه کلمه بیشتر است و جا نمی‌شود؟", big: "دلار چند؟" }), "دلار چند؟");
  assert.deepEqual(coverProblems({ big: "یک خبر بی‌پرسش" }), ["the cover does not ask: «یک خبر بی‌پرسش»"]);
  for (const f of fs.readdirSync(new URL("../samples/", import.meta.url)).filter((x) => x.endsWith(".cover.json"))) {
    const c = JSON.parse(fs.readFileSync(new URL(`../samples/${f}`, import.meta.url), "utf8"));
    assert.deepEqual(coverProblems(c), [], f);
  }
});
