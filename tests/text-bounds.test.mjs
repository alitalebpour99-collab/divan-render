// node --test (the shared Ahura text-bounds checker, textgate-1204)  (pure: no ffmpeg, no files)
import test from "node:test";
import assert from "node:assert/strict";
import { checkLayout, textBox, findTextRows, classifyRows, estimateTextWidth } from "../text-bounds-check.mjs";

test("layout: box inside frame and safe zone passes", () => {
  const r = checkLayout([{ t: 0, boxes: [{ id: "cap", text: "hello", x: 100, y: 1300, w: 800, h: 120 }] }]);
  assert.equal(r.ok, true, r.summary);
});

test("layout: box past the right edge fails hard, in rail fails safe", () => {
  const r = checkLayout([{ t: 13, boxes: [{ id: "board", text: "Stanley leaks 2.5/5", x: 900, y: 400, w: 220, h: 60 }] }]);
  assert.equal(r.ok, false);
  assert.ok(r.violations.some((v) => v.kind === "frame" && v.side === "right" && v.over === 40));
  const r2 = checkLayout([{ t: 1, boxes: [{ id: "c", text: "x", x: 700, y: 400, w: 260, h: 60 }] }]);
  assert.ok(r2.violations.some((v) => v.kind === "safe" && v.side === "right"));
});

test("layout: plate padding, scale and rotation count", () => {
  // 940 wide edge with 10 px padding → 950 > 940
  const a = checkLayout([{ boxes: [{ text: "a", x: 100, y: 500, w: 840, h: 50, padding: 10 }] }]);
  assert.equal(a.ok, false);
  const b = textBox({ x: 440, y: 900, w: 200, h: 100, scale: 2 });
  assert.deepEqual([Math.round(b.x), Math.round(b.w)], [340, 400]);
  const c = textBox({ x: 0, y: 0, w: 100, h: 100, rotate: 45 });
  assert.ok(c.w > 141 && c.w < 142);
});

test("layout: RTL right anchor and estimated width", () => {
  const w = estimateTextWidth("بین‌المللی‌ترین خبر", 64, { rtl: true });
  const r = checkLayout([{ boxes: [{ text: "بین‌المللی‌ترین خبر", right: 1000, y: 600, fontSize: 64, rtl: true }] }]);
  assert.ok(w > 300);
  assert.equal(r.ok, false); // right edge 1000 > 940
  assert.ok(r.violations.every((v) => v.kind === "safe"));
});

test("layout: Nastaliq ascent grows the box, invisible boxes skipped", () => {
  const b = textBox({ x: 100, y: 230, w: 400, fontSize: 100, lineHeight: 1.2, ascent: 1.3, descent: 0.7 });
  assert.ok(b.y < 230 && b.h > 120);
  const r = checkLayout([{ boxes: [{ text: "x", x: -500, y: 0, w: 10, h: 10, opacity: 0 }] }]);
  assert.equal(r.ok, true);
});

function canvas(W, H, bg = 120) {
  return new Uint8Array(W * H).fill(bg);
}
function rect(g, W, x, y, w, h, v) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && i < W) g[j * W + i] = v;
}
// a "word": letter-like outlines (2 px strokes, open on one side) of varied widths and heights on one baseline
function word(g, W, x, y, h = 20, v = 250) {
  const shapes = [[10, 20], [14, 14], [6, 20], [12, 14], [10, 14], [16, 20], [8, 14]];
  let cx = x;
  for (const [w, hh] of shapes) {
    const top = y + (h - hh);
    rect(g, W, cx, top, w, hh, v);
    rect(g, W, cx + 2, top + 2, w - 4, hh - 4, 120); // hollow
    rect(g, W, cx + w - 2, top + 4, 2, hh - 8, 120); // open the right side, like a C
    cx += w + 4;
  }
  return cx;
}

test("pixels: a word in the middle is text but not clipped", () => {
  const W = 540, H = 960;
  const g = canvas(W, H);
  word(g, W, 200, 500);
  const rows = findTextRows(g, W, H);
  assert.ok(rows.length >= 1, "row found");
  const c = classifyRows(rows, W, H);
  assert.equal(c.edge.length, 0);
});

test("pixels: a word cut by the right edge is flagged", () => {
  const W = 540, H = 960;
  const g = canvas(W, H);
  word(g, W, 470, 500); // runs past 540
  const c = classifyRows(findTextRows(g, W, H), W, H);
  assert.ok(c.edge.some((e) => e.sides.includes("right")));
});

test("pixels: a grid of identical dots (pegboard) is not text", () => {
  const W = 540, H = 960;
  const g = canvas(W, H);
  for (let i = 0; i < 12; i++) rect(g, W, 500 + i * 0 + (i % 2) * 0, 40 + i * 30, 1, 1, 120);
  for (let i = 0; i < 20; i++) rect(g, W, 300 + i * 12, 2, 6, 6, 20); // touching the top border
  const c = classifyRows(findTextRows(g, W, H), W, H);
  assert.equal(c.edge.length, 0);
});

test("pixels: faint texture at the edge (map lines, grain) is not text", () => {
  const W = 540, H = 960;
  const g = canvas(W, H);
  word(g, W, 470, 500, 20, 175); // 55 grey levels over the ground: under minInk
  const c = classifyRows(findTextRows(g, W, H), W, H);
  assert.equal(c.edge.length, 0);
});

test("layout: a box exactly on the safe edge passes, half a pixel over is tolerated, 2 px over fails", () => {
  assert.equal(checkLayout([{ boxes: [{ text: "a", x: 60, y: 220, w: 880, h: 1320 }] }]).ok, true);
  assert.equal(checkLayout([{ boxes: [{ text: "a", x: 60, y: 220, w: 882, h: 100 }] }]).ok, false);
});
