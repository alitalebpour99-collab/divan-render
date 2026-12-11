#!/usr/bin/env node
/*
 * text-bounds-check: "text fully in frame" hard gate (textgate-1204, 4 Dec 2026).
 * Ali, 4 Dec, after the Pickwise upgrade sample: «pickwise matn o ina bazan tu kadr nist — hame project ha
 * deghat beshe be in mozo». Text and labels must never leave the frame or sit under the platform UI.
 *
 * Two layers, one file (no dependencies, Node >= 18; copy it into a repo as-is):
 *
 * (a) LAYOUT layer: the engine hands in its text boxes per frame/beat (after transforms, with font metrics,
 *     plate padding, RTL anchor). Fails when any box is not fully inside 1080x1920 (hard) or inside the
 *     platform safe zone of its profile (top 220, bottom 380, left 60, right 140 by default; ahura-video-qc).
 *       import { checkLayout } from "./text-bounds-check.mjs";
 *       const r = checkLayout([{ t: 0.5, boxes: [{ id: "cap", text: "Hi", x: 70, y: 1300, w: 860, h: 120 }] }]);
 *       if (!r.ok) throw new Error(r.summary);
 *     CLI: node text-bounds-check.mjs layout boxes.json [--profile iforia] [--json]
 *          (boxes.json = [{t|frame, boxes:[...]}] or {frames:[...], profile?, safe?})
 *
 * (b) PIXEL layer: on the rendered file, samples a frame every 0.25 s (half resolution, grey), finds text-like
 *     glyph rows (high-contrast components of glyph size, >= 3 in a row, varied widths) and fails when a text
 *     row touches the outer 12 px border (at 1080x1920) for >= 0.5 s, i.e. a caption/label clipped by the frame.
 *     Rows inside the UI rails are reported as warnings (the layout layer owns that hard check).
 *     CLI: node text-bounds-check.mjs pixels final.mp4 [--every 0.25] [--border 12] [--min-run 0.5]
 *          [--allow 0-1.2,30-31] [--json] [--sheet out.json]
 *     A text row = >= 3 glyph components of one height family on one baseline, side by side (not piled), strokes
 *     not discs (median fill <= 0.72), on a calm ground (median ground std <= 38) with strong ink (median contrast
 *     >= 70); long straight runs (plate outlines) are cut out first so a letter touching its plate edge still counts.
 *     A run continues only while the same row (overlapping in y for left/right) stays on the border.
 *     Calibrated 4 Dec 2026 on 15 phone copies: Pickwise upgrade sample FAILS 12.25-28.75 s right (proof board
 *     "$29.99"/"Stanley" cut), Iforia upgrade sample PASSES; divan/bidar/motofizik upgrade samples, divan-test,
 *     Iforia blood + sneeze, 3 Setavaz Shorts PASS; true catches: Iforia toast «DOWN» sign (left 21.5-23.25 s),
 *     Iforia voyager ring labels «1,000 km»/«billion» (11-15 s), Sir SoSo meme formula and HUD line cut at the edge.
 *     ~5 s per 35 s phone copy on the laptop.
 *
 * Exit codes: 0 pass, 1 fail, 2 usage/ffmpeg error.
 * Laptop rule (ahura-ops-rules §4): ffmpeg runs with -threads 2; take ahura-city/.render-lock first on the laptop.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const FRAME = Object.freeze({ w: 1080, h: 1920 });

// Platform UI rails at 1080x1920 (ahura-video-qc Gate 1). Project grids may be stricter, never looser on
// the frame itself: the frame check (0..1080, 0..1920) is always hard.
export const PROFILES = Object.freeze({
  default: { top: 220, bottom: 380, left: 60, right: 140 },
  strict: { top: 220, bottom: 420, left: 60, right: 140 },
  pickwise: { top: 220, bottom: 380, left: 60, right: 140 },
  iforia: { top: 200, bottom: 380, left: 40, right: 120 }, // repo text-safe x 40-960, y 200-1540
  divan: { top: 220, bottom: 380, left: 60, right: 140 },
  bidar: { top: 220, bottom: 380, left: 60, right: 140 },
  setavaz: { top: 220, bottom: 380, left: 60, right: 140 },
  sirsoso: { top: 220, bottom: 380, left: 60, right: 140 },
  motofizik: { top: 220, bottom: 380, left: 60, right: 140 },
});

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Rough advance width when the engine cannot measure (Python/ffmpeg engines). Errs wide on purpose. */
export function estimateTextWidth(text, fontSize, { rtl = false, bold = false, letterSpacing = 0 } = {}) {
  let em = 0;
  for (const ch of String(text || "")) {
    if (/\s/.test(ch)) em += 0.3;
    else if (/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(ch)) em += 0.52; // Persian/Arabic
    else if (/[A-Z0-9$%#@&]/.test(ch)) em += 0.68;
    else if (/[il.,:;!'|]/.test(ch)) em += 0.3;
    else if (/[‌-‏]/.test(ch)) em += 0;
    else em += 0.56;
  }
  if (bold) em *= 1.08;
  if (rtl) em *= 1.05;
  return em * fontSize + Math.max(0, [...String(text || "")].length - 1) * letterSpacing;
}

/**
 * Box of one text element in frame pixels, after transforms.
 * Input (all px at 1080x1920 unless noted):
 *   x,y,w,h            layout box before transform (or right instead of x for RTL/end-anchored text)
 *   text,fontSize       optional; w defaults to estimateTextWidth, h to lines*lineHeight*fontSize
 *   lineHeight (em, 1.2) lines (1) ascent/descent (em; glyph ink that may poke out of the line box,
 *                       Nastaliq ~1.1/0.6) overhang (px, every side)
 *   padding             plate padding: number or {x,y} or {top,right,bottom,left}; the plate counts as text
 *   transform           {translateX,translateY,scale,scaleX,scaleY,rotate(deg),originX,originY} origin in px
 *                       (absolute) or 0..1 fractions of the box (default 0.5,0.5 like CSS)
 *   scale/rotate/translateX/translateY may also sit on the box itself.
 */
export function textBox(b) {
  const fs_ = num(b.fontSize, 0);
  const lines = Math.max(1, num(b.lines, 1));
  const lh = num(b.lineHeight, 1.2);
  let w = b.w ?? b.width;
  if (w == null && b.text != null && fs_) w = estimateTextWidth(b.text, fs_, b);
  let h = b.h ?? b.height;
  if (h == null && fs_) h = lines * lh * fs_;
  w = num(w, 0);
  h = num(h, 0);
  let x = b.x ?? b.left;
  if (x == null && b.right != null) x = num(b.right) - w;
  if (x == null && b.cx != null) x = num(b.cx) - w / 2;
  let y = b.y ?? b.top;
  if (y == null && b.bottom != null) y = num(b.bottom) - h;
  if (y == null && b.cy != null) y = num(b.cy) - h / 2;
  x = num(x);
  y = num(y);
  // glyph ink outside the line box (tall Nastaliq/Arabic marks, descenders)
  if (fs_ && (b.ascent != null || b.descent != null)) {
    const ink = (num(b.ascent, 0.9) + num(b.descent, 0.3)) * fs_;
    const extra = Math.max(0, ink - lh * fs_) / 2;
    y -= extra;
    h += 2 * extra;
  } else if (fs_ && /nastaliq|gulzar/i.test(String(b.font || b.fontFamily || ""))) {
    y -= 0.15 * fs_;
    h += 0.3 * fs_;
  }
  const p = b.padding;
  const pad =
    typeof p === "number"
      ? { top: p, right: p, bottom: p, left: p }
      : p
        ? { top: num(p.top ?? p.y), right: num(p.right ?? p.x), bottom: num(p.bottom ?? p.y), left: num(p.left ?? p.x) }
        : { top: 0, right: 0, bottom: 0, left: 0 };
  const ov = num(b.overhang, 0);
  x -= pad.left + ov;
  y -= pad.top + ov;
  w += pad.left + pad.right + 2 * ov;
  h += pad.top + pad.bottom + 2 * ov;

  const t = { ...(b.transform || {}) };
  for (const k of ["scale", "scaleX", "scaleY", "rotate", "translateX", "translateY", "originX", "originY"])
    if (t[k] == null && b[k] != null) t[k] = b[k];
  const sx = num(t.scaleX ?? t.scale, 1);
  const sy = num(t.scaleY ?? t.scale, 1);
  const ox0 = t.originX == null ? 0.5 : num(t.originX);
  const oy0 = t.originY == null ? 0.5 : num(t.originY);
  const ox = Math.abs(ox0) <= 1 ? x + ox0 * w : ox0;
  const oy = Math.abs(oy0) <= 1 ? y + oy0 * h : oy0;
  const a = (num(t.rotate, 0) * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const tx = num(t.translateX, 0);
  const ty = num(t.translateY, 0);
  const pts = [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ].map(([px, py]) => {
    const dx = (px - ox) * sx;
    const dy = (py - oy) * sy;
    return [ox + dx * c - dy * s + tx, oy + dx * s + dy * c + ty];
  });
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/**
 * frames: [{ t | frame, boxes: [box...] }]   (a box with opacity 0 or visible:false is skipped)
 * opts:   { profile: "default"|name|{top,bottom,left,right}, safe: {...override}, frameW, frameH, fps,
 *           tolerance (px, default 0.5), allowSafe: [ids that may sit in the UI rails, e.g. an AI chip] }
 * Returns { ok, checked, violations: [{t, id, text, kind:"frame"|"safe", side, over, box}], summary }.
 */
export function checkLayout(frames, opts = {}) {
  const W = num(opts.frameW, FRAME.w);
  const H = num(opts.frameH, FRAME.h);
  const prof = typeof opts.profile === "object" && opts.profile ? opts.profile : PROFILES[opts.profile || "default"] || PROFILES.default;
  const safe = { ...prof, ...(opts.safe || {}) };
  const tol = num(opts.tolerance, 0.5);
  const allowSafe = new Set(opts.allowSafe || []);
  const out = [];
  let checked = 0;
  for (const f of frames || []) {
    const t = f.t != null ? num(f.t) : f.frame != null ? num(f.frame) / num(opts.fps, 30) : null;
    for (const b of f.boxes || []) {
      if (b.visible === false || num(b.opacity, 1) <= 0.02) continue;
      if (!b.text && b.text !== undefined && !b.plate) continue;
      checked++;
      const r = textBox(b);
      const id = b.id ?? b.name ?? "";
      const text = b.text != null ? String(b.text).slice(0, 60) : "";
      const sides = { left: -r.x, top: -r.y, right: r.x + r.w - W, bottom: r.y + r.h - H };
      let hard = false;
      for (const [side, over] of Object.entries(sides))
        if (over > tol) {
          out.push({ t, id, text, kind: "frame", side, over: +over.toFixed(1), box: round(r) });
          hard = true;
        }
      if (hard || allowSafe.has(id) || b.ui === true) continue;
      const s2 = {
        left: safe.left - r.x,
        top: safe.top - r.y,
        right: r.x + r.w - (W - safe.right),
        bottom: r.y + r.h - (H - safe.bottom),
      };
      for (const [side, over] of Object.entries(s2))
        if (over > tol) out.push({ t, id, text, kind: "safe", side, over: +over.toFixed(1), box: round(r) });
    }
  }
  const summary = out.length
    ? `text-bounds layout FAIL: ${out.length} violation(s); first: ${fmt(out[0])}`
    : `text-bounds layout PASS: ${checked} text box(es) inside frame and safe zone`;
  return { ok: out.length === 0, checked, safe, violations: out, summary };
}

/** Throws with a readable message when the layout fails (for render scripts / copy guards). */
export function assertLayout(frames, opts) {
  const r = checkLayout(frames, opts);
  if (!r.ok) {
    const e = new Error(r.summary + "\n" + r.violations.slice(0, 12).map(fmt).join("\n"));
    e.report = r;
    throw e;
  }
  return r;
}

const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
const fmt = (v) =>
  `${v.t != null ? `t=${(+v.t).toFixed(2)}s ` : ""}${v.id ? `[${v.id}] ` : ""}${v.text ? `"${v.text}" ` : ""}${v.kind === "frame" ? "OUT OF FRAME" : "in UI rail"} ${v.side} by ${v.over}px (box ${v.box.x},${v.box.y} ${v.box.w}x${v.box.h})`;

// ---------------------------------------------------------------- pixel layer

export const PIXEL_DEFAULTS = Object.freeze({
  every: 0.25, // s between samples
  aw: 540, // analysis width (height follows 9:16)
  border: 12, // px at 1080 wide
  minRun: 0.5, // s a clipped row must persist (a whip-in passing the edge is motion, not a fault)
  contrast: 34, // grey levels against the local mean
  win: 12, // local-mean half window (analysis px)
  minGlyph: 5, // glyph height range (analysis px) ~ 10-130 px at 1080
  maxGlyph: 65,
  minRow: 3, // glyphs in a text row
  baseline: 0.6, // share of a row's glyphs whose bottom sits on the row's baseline
  maxFill: 0.72, // median ink share of a glyph's box (discs and blobs fill ~0.78)
  maxStroke: 48, // vertical ink runs longer than this (analysis px) are plate/frame lines, not strokes
  maxRule: 200, // horizontal ink runs longer than this are rules/plate edges
  minInk: 70, // median ink-to-ground contrast of a row (text 83-207, map/PCB texture 25-56; 4 Dec)
  maxGround: 38, // median std of the grey ground right around a row's glyphs (text 16-34, chips/spray 41-83; 4 Dec)
});

/**
 * Finds text-like rows in one grey frame. Pure; exported for tests and engines that already hold frames.
 * gray: Uint8Array/Buffer of W*H. Returns [{x0,y0,x1,y1,n,polarity}] in analysis pixels.
 */
export function findTextRows(gray, W, H, o = {}) {
  const P = { ...PIXEL_DEFAULTS, ...o };
  // integral image for the local mean
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += gray[y * W + x];
      I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row;
    }
  }
  const r = P.win;
  const mean = (x, y) => {
    const x0 = Math.max(0, x - r);
    const y0 = Math.max(0, y - r);
    const x1 = Math.min(W, x + r + 1);
    const y1 = Math.min(H, y + r + 1);
    const s = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
    return s / ((x1 - x0) * (y1 - y0));
  };
  const means = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) means[y * W + x] = mean(x, y);
  const rows = [];
  for (const pol of [1, -1]) {
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) mask[i] = pol * (gray[i] - means[i]) > P.contrast ? 1 : 0;
    // a plate's outline that touches its last letter would swallow that letter into one big ring: cut long straight
    // runs (longer than any glyph stroke) out of the mask first
    cutRuns(mask, W, H, P.maxStroke, P.maxRule);
    const comps = components(mask, W, H);
    const glyphs = comps.filter((c) => {
      const w = c.x1 - c.x0 + 1;
      const h = c.y1 - c.y0 + 1;
      const fill = c.n / (w * h);
      c.fill = fill;
      if (!(h >= P.minGlyph && h <= P.maxGlyph && w >= 1 && w <= 5 * h && c.n >= 6 && fill > 0.1 && fill < 0.92)) return false;
      // letters stand on a calm ground (a plate, an outline, a scrim, flat colour); sparks and chips on texture do not
      c.bg = groundStd(gray, mask, W, H, c);
      return true;
    });
    for (const line of groupRows(glyphs, P)) rows.push({ ...line, polarity: pol > 0 ? "light" : "dark" });
  }
  return rows;
}

function groundStd(gray, mask, W, H, c) {
  const x0 = Math.max(0, c.x0 - 2), x1 = Math.min(W - 1, c.x1 + 2), y0 = Math.max(0, c.y0 - 2), y1 = Math.min(H - 1, c.y1 + 2);
  let n = 0, s = 0, s2 = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (mask[i]) continue;
      const v = gray[i];
      n++;
      s += v;
      s2 += v * v;
    }
  if (n < 4) return 0;
  const m = s / n;
  // ink-to-ground contrast of this glyph (grey levels), kept for the row's verdict
  let ni = 0, si = 0;
  for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (mask[y * W + x]) (ni++, (si += gray[y * W + x]));
  c.con = ni ? Math.abs(si / ni - m) : 0;
  return Math.sqrt(Math.max(0, s2 / n - m * m));
}

function cutRuns(mask, W, H, vmax, hmax) {
  for (let x = 0; x < W; x++) {
    let a = -1;
    for (let y = 0; y <= H; y++) {
      const on = y < H && mask[y * W + x];
      if (on && a < 0) a = y;
      if (!on && a >= 0) {
        if (y - a > vmax) for (let k = a; k < y; k++) mask[k * W + x] = 0;
        a = -1;
      }
    }
  }
  for (let y = 0; y < H; y++) {
    let a = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && mask[y * W + x];
      if (on && a < 0) a = x;
      if (!on && a >= 0) {
        if (x - a > hmax) for (let k = a; k < x; k++) mask[y * W + k] = 0;
        a = -1;
      }
    }
  }
}

function components(mask, W, H) {
  const lab = new Int32Array(W * H).fill(-1);
  const out = [];
  const stack = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    const id = out.length;
    const c = { x0: W, y0: H, x1: -1, y1: -1, n: 0 };
    lab[i] = id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop();
      const x = j % W;
      const y = (j - x) / W;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      if (c.n > 40000) continue; // huge blobs are background, stop growing them early
      if (x > 0 && mask[j - 1] && lab[j - 1] < 0) (lab[j - 1] = id), stack.push(j - 1);
      if (x < W - 1 && mask[j + 1] && lab[j + 1] < 0) (lab[j + 1] = id), stack.push(j + 1);
      if (y > 0 && mask[j - W] && lab[j - W] < 0) (lab[j - W] = id), stack.push(j - W);
      if (y < H - 1 && mask[j + W] && lab[j + W] < 0) (lab[j + W] = id), stack.push(j + W);
    }
    out.push(c);
  }
  return out;
}

function groupRows(gl, P) {
  const n = gl.length;
  const par = Array.from({ length: n }, (_, i) => i);
  const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const sorted = gl.map((g, i) => i).sort((a, b) => gl[a].x0 - gl[b].x0);
  for (let a = 0; a < n; a++) {
    const A = gl[sorted[a]];
    const ha = A.y1 - A.y0 + 1;
    for (let b = a + 1; b < n; b++) {
      const B = gl[sorted[b]];
      const hb = B.y1 - B.y0 + 1;
      const gap = B.x0 - A.x1;
      if (gap > 1.1 * Math.max(ha, hb)) break;
      const ov = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0) + 1;
      if (ov < 0.5 * Math.min(ha, hb)) continue;
      if (Math.max(ha, hb) / Math.min(ha, hb) > 1.9) continue;
      par[find(sorted[a])] = find(sorted[b]);
    }
  }
  const groups = new Map();
  gl.forEach((g, i) => {
    const k = find(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  });
  const lines = [];
  for (const g0 of groups.values()) {
    if (g0.length < P.minRow) continue;
    // one family of letter heights: a bottle cap, a sleeve or a plate corner that touches a word is not a letter
    const hs0 = g0.map((c) => c.y1 - c.y0 + 1).sort((p, q2) => p - q2);
    const med = hs0[Math.floor(hs0.length / 2)];
    const g = g0.filter((c) => {
      const h = c.y1 - c.y0 + 1;
      // a blob on a busy ground beside a word (spray, a sleeve, leaves) is not one of its letters
      return h >= 0.55 * med && h <= 1.55 * med && (c.bg ?? 0) <= 1.3 * P.maxGround;
    }).sort((p, q2) => p.x0 - q2.x0);
    if (g.length < P.minRow) continue;
    // letters sit side by side; chips, foam and leaves pile over each other
    let over = 0;
    for (let i = 1; i < g.length; i++) if (g[i].x0 < g[i - 1].x1 - 1) over++;
    if (over / (g.length - 1) > 0.34) continue;
    const ws = g.map((c) => c.x1 - c.x0 + 1);
    const hs = g.map((c) => c.y1 - c.y0 + 1);
    const mw = ws.reduce((s, v) => s + v, 0) / ws.length;
    const mh = hs.reduce((s, v) => s + v, 0) / hs.length;
    // a pegboard / tile / dot grid is a row of identical blobs; text glyphs vary in width or height
    const spread = (Math.max(...ws) - Math.min(...ws)) / mw + (Math.max(...hs) - Math.min(...hs)) / mh;
    if (spread < 0.35) continue;
    // letters stand on one baseline; sparks, bokeh, foam and peel do not
    const bottoms = g.map((c) => c.y1).sort((p, q2) => p - q2);
    const mid = bottoms[Math.floor(bottoms.length / 2)];
    const tol = Math.max(1.5, 0.2 * mh);
    const onBase = g.filter((c) => Math.abs(c.y1 - mid) <= tol).length / g.length;
    if (onBase < P.baseline) continue;
    // and they are strokes, not filled discs
    const fills = g.map((c) => c.fill ?? 0.5).sort((p, q2) => p - q2);
    if (fills[Math.floor(fills.length / 2)] > P.maxFill) continue;
    const grounds = g.map((c) => c.bg ?? 0).sort((p, q2) => p - q2);
    const ground = grounds[Math.floor(grounds.length / 2)];
    if (ground > P.maxGround) continue;
    // and they are made to be read: strong ink against that ground (texture, circuitry and grain are faint)
    const cons = g.map((c) => c.con ?? 0).sort((p, q2) => p - q2);
    if (cons[Math.floor(cons.length / 2)] < P.minInk) continue;
    lines.push({
      x0: Math.min(...g.map((c) => c.x0)),
      y0: Math.min(...g.map((c) => c.y0)),
      x1: Math.max(...g.map((c) => c.x1)),
      y1: Math.max(...g.map((c) => c.y1)),
      n: g.length,
      glyphH: +mh.toFixed(1),
      ground: Math.round(ground),
      ...(P.debug ? { glyphs: g.map((c) => [c.x0, c.y0, c.x1 - c.x0 + 1, c.y1 - c.y0 + 1, +c.fill.toFixed(2), Math.round(c.bg), Math.round(c.con)]).sort((p, q2) => p[0] - q2[0]) } : {}),
    });
  }
  return lines;
}

/** Classifies rows of one frame against the border (fail) and the UI rails (warn). Coordinates out in 1080 px. */
export function classifyRows(rows, W, H, o = {}) {
  const P = { ...PIXEL_DEFAULTS, ...o };
  const k = FRAME.w / W;
  const b = P.border / k;
  const safe = { ...(PROFILES[o.profile] || PROFILES.default), ...(o.safe || {}) };
  const edge = [];
  const rail = [];
  for (const r of rows) {
    const sides = [];
    if (r.x0 < b) sides.push("left");
    if (r.x1 >= W - b) sides.push("right");
    if (r.y0 < b) sides.push("top");
    if (r.y1 >= H - b) sides.push("bottom");
    const box = { x: Math.round(r.x0 * k), y: Math.round(r.y0 * k), w: Math.round((r.x1 - r.x0 + 1) * k), h: Math.round((r.y1 - r.y0 + 1) * k), glyphs: r.n };
    if (sides.length) edge.push({ ...box, sides, cut: r.x0 === 0 || r.y0 === 0 || r.x1 === W - 1 || r.y1 === H - 1 });
    else {
      const rs = [];
      if (box.y < safe.top) rs.push("top");
      if (box.y + box.h > FRAME.h - safe.bottom) rs.push("bottom");
      if (box.x + box.w > FRAME.w - safe.right) rs.push("right");
      if (box.x < safe.left) rs.push("left");
      if (rs.length) rail.push({ ...box, sides: rs });
    }
  }
  return { edge, rail };
}

/** Streams the video through ffmpeg and checks every sample. Resolves the report; never rejects on a FAIL. */
export function checkVideo(file, o = {}) {
  const P = { ...PIXEL_DEFAULTS, ...o };
  const W = P.aw;
  const H = Math.round((W * 16) / 9);
  const N = W * H;
  const allow = (P.allow || []).map((r) => (Array.isArray(r) ? r : String(r).split("-").map(Number)));
  return new Promise((resolve, reject) => {
    const ff = spawn(o.ffmpeg || "ffmpeg", [
      "-hide_banner", "-nostats", "-v", "error", "-threads", "2", "-i", file, "-filter_threads", "1",
      "-vf", `fps=1/${P.every},scale=${W}:${H}:flags=area,format=gray`, "-an", "-f", "rawvideo", "-pix_fmt", "gray", "-",
    ]);
    let pending = Buffer.alloc(0);
    let idx = 0;
    let err = "";
    const samples = [];
    ff.stderr.on("data", (d) => (err += d));
    ff.stdout.on("data", (d) => {
      pending = pending.length ? Buffer.concat([pending, d]) : d;
      while (pending.length >= N) {
        const frame = pending.subarray(0, N);
        const t = +(idx * P.every).toFixed(2);
        const rows = findTextRows(frame, W, H, P);
        const c = classifyRows(rows, W, H, P);
        samples.push({ t, rows: rows.length, edge: c.edge, rail: c.rail });
        idx++;
        pending = Buffer.from(pending.subarray(N));
      }
    });
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg failed (${code}): ${err.slice(-400)}`));
      resolve(report(file, samples, P, allow));
    });
  });
}

/**
 * Synchronous form for gates written with spawnSync (Divan, Setavaz, Bidar film): runs this file's CLI.
 * Returns the report, or { ok:false, error } when ffmpeg or the check could not run (a gate that cannot
 * measure must not pass).
 */
export function checkVideoSync(file, o = {}) {
  const args = [fileURLToPath(import.meta.url), "pixels", file, "--json"];
  for (const [k, flag] of [["every", "every"], ["border", "border"], ["minRun", "min-run"], ["contrast", "contrast"], ["profile", "profile"]])
    if (o[k] != null) args.push(`--${flag}`, String(o[k]));
  if (o.allow?.length) args.push("--allow", o.allow.map((r) => (Array.isArray(r) ? r.join("-") : r)).join(","));
  const r = spawnSyncNode(args);
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { ok: false, error: `text-bounds check did not run: ${String(r.stderr || r.error || "").slice(0, 200)}`, clipped: [] };
  }
}

/** One-line verdict for a gate's detail column. */
export function describe(r) {
  if (r.error) return r.error;
  if (r.ok) return `no text row touches the ${r.border} px frame border (${r.samples} samples every ${r.every} s)`;
  return `text clipped by the frame: ${r.clipped.map((c) => `${c.side} ${c.from}-${c.to} s`).join(", ")}`;
}

function report(file, samples, P, allow) {
  const need = Math.max(1, Math.round(P.minRun / P.every));
  // runs of consecutive samples with a clipped text row on the same side
  const runs = [];
  for (const side of ["left", "right", "top", "bottom"]) {
    let a = null;
    let boxes = [];
    for (let i = 0; i <= samples.length; i++) {
      const now = i < samples.length ? samples[i].edge.filter((e) => e.sides.includes(side)) : [];
      // the same row as in the sample before (a clipped label stays put; sparks and passing things do not)
      const prev = a !== null && i > 0 ? samples[i - 1].edge.filter((e) => e.sides.includes(side)) : [];
      const same = (p, q2) => (side === "left" || side === "right" ? Math.min(p.y + p.h, q2.y + q2.h) - Math.max(p.y, q2.y) : Math.min(p.x + p.w, q2.x + q2.w) - Math.max(p.x, q2.x)) > 0;
      const hit = now.length > 0 && (a === null || now.some((e) => prev.some((p) => same(e, p))));
      if (!hit && a !== null && now.length) {
        // the row changed: close the run before this sample and start a new one here
        const n = i - a;
        const from = samples[a].t;
        const to = +(samples[i - 1].t + P.every).toFixed(2);
        const allowed = allow.some(([p, q2]) => from >= p - 0.05 && to <= q2 + 0.05);
        if (n >= need && !allowed) runs.push({ side, from, to, seconds: +(to - from).toFixed(2), samples: n, example: boxes[Math.floor(boxes.length / 2)] });
        a = i;
        boxes = now.map((e) => ({ t: samples[i].t, ...e }));
        continue;
      }
      if (hit) {
        if (a === null) (a = i), (boxes = []);
        boxes.push(...samples[i].edge.filter((e) => e.sides.includes(side)).map((e) => ({ t: samples[i].t, ...e })));
      } else if (a !== null) {
        const n = i - a;
        const from = samples[a].t;
        const to = +(samples[i - 1].t + P.every).toFixed(2);
        const allowed = allow.some(([p, q]) => from >= p - 0.05 && to <= q + 0.05);
        if (n >= need && !allowed) runs.push({ side, from, to, seconds: +(to - from).toFixed(2), samples: n, example: boxes[Math.floor(boxes.length / 2)] });
        a = null;
      }
    }
  }
  runs.sort((x, y) => x.from - y.from);
  const railSec = samples.filter((s) => s.rail.length).length * P.every;
  const dur = samples.length * P.every;
  return {
    file,
    duration: +dur.toFixed(2),
    samples: samples.length,
    every: P.every,
    border: P.border,
    minRun: P.minRun,
    ok: runs.length === 0,
    clipped: runs,
    clippedSeconds: +runs.reduce((s, r) => s + r.seconds, 0).toFixed(2),
    edgeSamples: samples.filter((s) => s.edge.length).length,
    railWarnSeconds: +railSec.toFixed(2),
    railExamples: samples.filter((s) => s.rail.length).slice(0, 6).map((s) => ({ t: s.t, ...s.rail[0] })),
    perSample: P.keepSamples ? samples : undefined,
  };
}

function spawnSyncNode(args) {
  return spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 20 * 60 * 1000 });
}

// ---------------------------------------------------------------- CLI

const isMain = (() => {
  try {
    return process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const pos = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && !["--json"].includes(args[i - 1])));
  let [mode, file] = pos;
  if (mode && !["layout", "pixels"].includes(mode)) [mode, file] = [/\.json$/i.test(mode) ? "layout" : "pixels", mode];
  const json = args.includes("--json");
  if (!file) {
    console.error(
      "usage:\n  node text-bounds-check.mjs pixels <video.mp4> [--every 0.25] [--border 12] [--min-run 0.5] [--allow a-b,c-d] [--profile p] [--json] [--sheet out.json]\n  node text-bounds-check.mjs layout <boxes.json> [--profile p] [--json]",
    );
    process.exit(2);
  }
  if (mode === "layout") {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const frames = Array.isArray(raw) ? raw : raw.frames;
    const r = checkLayout(frames, { profile: opt("profile", raw.profile || "default"), safe: raw.safe, allowSafe: raw.allowSafe, fps: raw.fps });
    if (json) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(r.summary);
      for (const v of r.violations.slice(0, 30)) console.log("  " + fmt(v));
    }
    process.exit(r.ok ? 0 : 1);
  }
  try {
    const r = await checkVideo(file, {
      every: Number(opt("every", PIXEL_DEFAULTS.every)),
      border: Number(opt("border", PIXEL_DEFAULTS.border)),
      minRun: Number(opt("min-run", PIXEL_DEFAULTS.minRun)),
      contrast: Number(opt("contrast", PIXEL_DEFAULTS.contrast)),
      allow: String(opt("allow", "")).split(",").filter(Boolean),
      profile: opt("profile", "default"),
      keepSamples: !!opt("sheet", ""),
    });
    if (opt("sheet", "")) fs.writeFileSync(opt("sheet"), JSON.stringify(r, null, 1));
    if (json) console.log(JSON.stringify({ ...r, perSample: undefined }, null, 2));
    else {
      console.log(`${file}: ${r.duration} s, ${r.samples} samples every ${r.every} s, border ${r.border} px`);
      for (const c of r.clipped)
        console.log(`  CLIPPED ${c.side} ${c.from}-${c.to} s (${c.seconds} s)  e.g. t=${c.example.t} box ${c.example.x},${c.example.y} ${c.example.w}x${c.example.h}${c.example.cut ? " cut by frame" : ""}`);
      if (r.railWarnSeconds) console.log(`  warn: text-like rows in the UI rails for ${r.railWarnSeconds} s (layout layer decides)`);
      console.log(r.ok ? "PASS: no text row touches the frame border" : `FAIL: text clipped by the frame for ${r.clippedSeconds} s`);
    }
    process.exit(r.ok ? 0 : 1);
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(2);
  }
}
