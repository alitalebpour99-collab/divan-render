// The desk (owner, 3 Dec 2026): when a Reel's topic is not a place it is told on Divan's night desk instead of the
// map, and its ideas are big, detailed objects that act on the narrator's words (acts.ts): bundles of banknotes, an
// oil barrel, a gauge, a wallet. Drawn by code in SVG (no stock art, no logos, no real banknote design), lit from the
// upper left, with an ink edge, 2–3 tone bands per surface and 1–2 "truth details" each (a barrel holds 159 litres;
// a bundle has its paper band; a gauge has its bezel screws). Motion vocabulary from ahura-object-detail-3d §4:
// drop-and-squash entrance, stacking, pour, highlight, nudge; the signature of Divan is «مُهر دیوان», the seal.
import React from "react";
import { interpolate, Easing, spring } from "remotion";
import { VAZIR } from "../map-engine/fonts";
import { levelOf, type PropId, type Verb } from "./acts";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const INK = "#0c1220";
export const DESK = { top: "#1b2537", mid: "#151d2c", low: "#10172a", line: "rgba(242,177,52,0.09)", amber: "#f2b134", paper: "#f3efe6" };

type ActList = { verb: Verb; t: number }[];
export type PropProps = { acts: ActList; f: number; width: number; label?: string; /** the gauge: one needle a road */ needles?: { color: string; to: number; t: number; key?: string }[] };

/** The entrance (drop 10 f with ease-in, squash 8 f, volume kept), a nudge's wobble, a highlight's pulse. */
function body(acts: ActList, fps = 30) {
  const e = acts.find((a) => a.verb === "enter");
  // not yet entered (the loop tail counts up to the drop): off the table, never hanging in the air
  if (!e || e.t < 0) return { on: false, y: -2000, sx: 1, sy: 1, rot: 0, glow: 0 };
  const t = e.t;
  const fall = interpolate(t, [0, 10], [-520, 0], { ...clamp, easing: Easing.in(Easing.cubic) });
  const sq = t < 10 ? 1 : interpolate(t, [10, 12, 15, 18], [1, 0.86, 1.04, 1], clamp);
  let rot = 0;
  let glow = 0;
  let pop = 0;
  for (const a of acts) {
    if (a.verb === "nudge" && a.t < 18) rot += Math.sin(a.t / 2.2) * 2.4 * Math.exp(-a.t / 6);
    if (a.verb === "show") {
      glow = Math.max(glow, interpolate(a.t, [0, 5, 26, 32], [0, 1, 1, 0], clamp));
      pop = Math.max(pop, 0.04 * Math.exp(-a.t / 7) * (a.t >= 0 ? 1 : 0));
    }
    if ((a.verb === "rise" || a.verb === "fall") && a.t < 14) pop = Math.max(pop, 0.025 * Math.exp(-a.t / 5));
  }
  // a slow breath while it stands (idle life), never a still frame
  const breath = 1 + 0.008 * Math.sin((t + 7) / 19);
  void fps;
  return { on: true, y: fall, sx: (1 / sq) * breath * (1 + pop), sy: sq * breath * (1 + pop), rot, glow };
}

const Shadow: React.FC<{ cx: number; cy: number; rx: number; k?: number }> = ({ cx, cy, rx, k = 1 }) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.16} fill="rgba(3,6,14,0.55)" opacity={k} filter="url(#dk-blur)" />
);
const Defs: React.FC = () => (
  <defs>
    <filter id="dk-blur" x="-30%" y="-80%" width="160%" height="260%">
      <feGaussianBlur stdDeviation="10" />
    </filter>
    <filter id="dk-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="14" />
    </filter>
    <linearGradient id="dk-steel" x1="0" x2="1">
      <stop offset="0" stopColor="#1d2b40" />
      <stop offset="0.18" stopColor="#3b5272" />
      <stop offset="0.34" stopColor="#5d7697" />
      <stop offset="0.55" stopColor="#30445f" />
      <stop offset="1" stopColor="#172235" />
    </linearGradient>
    <linearGradient id="dk-brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#f6d58a" />
      <stop offset="0.45" stopColor="#c9963a" />
      <stop offset="1" stopColor="#7a5719" />
    </linearGradient>
    <linearGradient id="dk-leather" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stopColor="#7a4a31" />
      <stop offset="1" stopColor="#4a2a1b" />
    </linearGradient>
    <linearGradient id="dk-oil" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#ffcf6b" />
      <stop offset="1" stopColor="#b8770f" />
    </linearGradient>
    <radialGradient id="dk-face" cx="0.4" cy="0.35" r="0.8">
      <stop offset="0" stopColor="#fbf8f0" />
      <stop offset="1" stopColor="#d9d2c0" />
    </radialGradient>
    <radialGradient id="dk-wax" cx="0.38" cy="0.32" r="0.75">
      <stop offset="0" stopColor="#ffd77a" />
      <stop offset="0.55" stopColor="#e0a52c" />
      <stop offset="1" stopColor="#8f5d10" />
    </radialGradient>
  </defs>
);

// ---------------- banknotes: bundles that stack, riffle and fly off ----------------

/** One bundle in an oblique view: the top note (its border, its medallion, a serial), the paper edges, the band. */
const Bundle: React.FC<{ x: number; y: number; top?: boolean; riffle?: number; tint?: string }> = ({ x, y, top = false, riffle = 0, tint = "#6fb58a" }) => {
  const W = 440;
  const D = 150;
  const H = 40;
  const sk = 90;
  const topFace = `M${x} ${y} L${x + W} ${y} L${x + W - sk} ${y + D} L${x - sk} ${y + D} Z`;
  const front = `M${x - sk} ${y + D} L${x + W - sk} ${y + D} L${x + W - sk} ${y + D + H} L${x - sk} ${y + D + H} Z`;
  const side = `M${x + W} ${y} L${x + W} ${y + H} L${x + W - sk} ${y + D + H} L${x + W - sk} ${y + D} Z`;
  const cx = x + W / 2 - sk / 2;
  const cy = y + D / 2;
  return (
    <g stroke={INK} strokeWidth={3} strokeLinejoin="round">
      <path d={front} fill="#e8e2cc" />
      {/* the paper edges: a hundred notes read as fine lines */}
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={x - sk + 6} x2={x + W - sk - 6} y1={y + D + 5 + i * 4} y2={y + D + 5 + i * 4} stroke={i % 2 ? "#b9b29a" : "#f7f3e6"} strokeWidth={1.4} />
      ))}
      <path d={side} fill="#c9c2a8" />
      <path d={topFace} fill={tint} />
      {/* border and guilloche of the top note */}
      <path d={`M${x + 14} ${y + 10} L${x + W - 16} ${y + 10} L${x + W - sk - 10} ${y + D - 10} L${x - sk + 18} ${y + D - 10} Z`} fill="none" stroke="#2f6a4a" strokeWidth={2.5} />
      {Array.from({ length: 7 }, (_, i) => (
        <ellipse key={i} cx={0} cy={0} rx={64 - i * 6} ry={34 - i * 3} fill="none" stroke="#3f7d5a" strokeWidth={1.2} transform={`translate(${cx} ${cy}) skewX(-28) rotate(${i * 9 - 27})`} />
      ))}
      <ellipse cx={0} cy={0} rx={34} ry={22} fill="#d6ead9" stroke="#2f6a4a" strokeWidth={2} transform={`translate(${cx} ${cy}) skewX(-28)`} />
      <text x={x + W - 70} y={y + 42} fill="#1f4d35" stroke="none" fontFamily={VAZIR} fontWeight={800} fontSize={30} transform={`skewX(-28) translate(${(y + 42) * 0.53} 0)`}>۱۰۰</text>
      <text x={x + 10} y={y + D - 22} fill="#1f4d35" stroke="none" fontFamily={VAZIR} fontWeight={700} fontSize={17} transform={`skewX(-28) translate(${(y + D - 22) * 0.53} 0)`}>الف ۰۴۷۱۲۳</text>
      {/* the paper band round the bundle */}
      <path d={`M${x + W * 0.42} ${y} L${x + W * 0.42 + 62} ${y} L${x + W * 0.42 + 62 - sk} ${y + D} L${x + W * 0.42 - sk} ${y + D} Z`} fill={DESK.amber} />
      <path d={`M${x + W * 0.42 - sk} ${y + D} L${x + W * 0.42 + 62 - sk} ${y + D} L${x + W * 0.42 + 62 - sk} ${y + D + H} L${x + W * 0.42 - sk} ${y + D + H} Z`} fill="#c48a1d" />
      {top && riffle > 0 ? (
        // the corner of the top notes lifts and flips (a count)
        <path d={`M${x + W - 4} ${y + 2} q${-40} ${-60 * riffle} ${-110} ${-40 * riffle} l${30} ${70} z`} fill="#e7f1e6" stroke={INK} strokeWidth={2.5} opacity={riffle} />
      ) : null}
    </g>
  );
};

export const BanknoteStack: React.FC<PropProps> = ({ acts, width }) => {
  const b = body(acts);
  if (!b.on) return null;
  const { level, from, t } = levelOf(acts, 3);
  const n = Math.max(1, Math.min(8, level));
  const nFrom = Math.max(1, Math.min(8, from));
  const shows = acts.filter((a) => a.verb === "show" || a.verb === "nudge");
  const lastShow = shows.length ? shows[shows.length - 1].t : 999;
  const riffle = lastShow < 16 ? Math.sin((Math.min(lastShow, 16) / 16) * Math.PI) : 0;
  const step = 46;
  const baseY = 520;
  const growing = n > nFrom && t < 14;
  const leaving = n < nFrom && t < 16;
  const items = Array.from({ length: Math.max(n, nFrom) }, (_, i) => i);
  return (
    <svg width={width} height={width * 0.92} viewBox="-60 -140 720 660" style={{ overflow: "visible" }}>
      <Defs />
      <g transform={`translate(0 ${b.y}) rotate(${b.rot} 300 520) translate(300 520) scale(${b.sx} ${b.sy}) translate(-300 -520)`}>
        <Shadow cx={290} cy={baseY + 40} rx={300} />
        {items.map((i) => {
          const isNew = growing && i === n - 1;
          const isGone = leaving && i >= n;
          const dy = isNew ? interpolate(t, [0, 8], [-260, 0], { ...clamp, easing: Easing.in(Easing.quad) }) : 0;
          const sq = isNew && t >= 8 ? interpolate(t, [8, 10, 13], [0.9, 1.03, 1], clamp) : 1;
          const gx = isGone ? interpolate(t, [0, 14], [0, 520], { ...clamp, easing: Easing.in(Easing.cubic) }) : 0;
          const go = isGone ? interpolate(t, [6, 16], [1, 0], clamp) : 1;
          const gr = isGone ? interpolate(t, [0, 14], [0, 24], clamp) : 0;
          if (!isGone && i >= n) return null;
          const y = baseY - 190 - i * step;
          return (
            <g key={i} opacity={go} transform={`translate(${gx} ${dy}) rotate(${gr} 300 ${y}) translate(0 ${y + 95}) scale(1 ${sq}) translate(0 ${-(y + 95)})`}>
              <Bundle x={130} y={y} top={i === n - 1} riffle={i === n - 1 ? riffle : 0} />
            </g>
          );
        })}
        {b.glow > 0 ? <rect x={20} y={baseY - 200 - n * step} width={560} height={n * step + 230} rx={30} fill="none" stroke={DESK.amber} strokeWidth={8} opacity={b.glow * 0.9} filter="url(#dk-glow)" /> : null}
      </g>
    </svg>
  );
};

// ---------------- the oil barrel: a sight glass that fills, a tap that pours ----------------

export const Barrel: React.FC<PropProps> = ({ acts, width }) => {
  const b = body(acts);
  if (!b.on) return null;
  const { level, from, t } = levelOf(acts, 3);
  const L = (x: number) => Math.max(0.08, Math.min(1, x / 5));
  const fill = interpolate(t, [0, 18], [L(from), L(level)], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const pouring = level < from && t < 30;
  const pourK = pouring ? interpolate(t, [0, 4, 22, 30], [0, 1, 1, 0], clamp) : 0;
  const filling = level > from && t < 20;
  const fillK = filling ? interpolate(t, [0, 4, 14, 20], [0, 1, 1, 0], clamp) : 0;
  const W = 360;
  const H = 500;
  const x0 = 120;
  const y0 = 60;
  const ry = 46;
  const glassH = H - 150;
  const gy = y0 + 95 + glassH * (1 - fill);
  return (
    <svg width={width} height={width * 1.05} viewBox="0 -30 640 680" style={{ overflow: "visible" }}>
      <Defs />
      <g transform={`translate(0 ${b.y}) rotate(${b.rot} 300 580) translate(300 580) scale(${b.sx} ${b.sy}) translate(-300 -580)`}>
        <Shadow cx={x0 + W / 2} cy={y0 + H + 18} rx={250} />
        {/* the oil it pours lands as a pool that spreads */}
        {pourK > 0 || level < from ? <ellipse cx={x0 + W + 70} cy={y0 + H + 14} rx={30 + 90 * Math.min(1, t / 26)} ry={(30 + 90 * Math.min(1, t / 26)) * 0.18} fill="#1b130a" stroke="#6b4a12" strokeWidth={3} opacity={level < from ? 0.95 : 0} /> : null}
        {/* the body: a steel drum with shading bands */}
        <path d={`M${x0} ${y0} V${y0 + H} A${W / 2} ${ry} 0 0 0 ${x0 + W} ${y0 + H} V${y0} Z`} fill="url(#dk-steel)" stroke={INK} strokeWidth={5} />
        {/* two rolling hoops, raised */}
        {[0.33, 0.67].map((k) => (
          <g key={k}>
            <path d={`M${x0 - 6} ${y0 + H * k} A${W / 2 + 6} ${ry} 0 0 0 ${x0 + W + 6} ${y0 + H * k}`} fill="none" stroke={INK} strokeWidth={16} />
            <path d={`M${x0 - 4} ${y0 + H * k - 3} A${W / 2 + 4} ${ry} 0 0 0 ${x0 + W + 4} ${y0 + H * k - 3}`} fill="none" stroke="#7d95b5" strokeWidth={6} />
          </g>
        ))}
        {/* the weld seam */}
        <line x1={x0 + W * 0.82} y1={y0 + 30} x2={x0 + W * 0.82} y2={y0 + H + 30} stroke="#16202f" strokeWidth={3} strokeDasharray="10 7" />
        {/* the label plate, its words, the truth detail: 159 litres */}
        <path d={`M${x0 + 40} ${y0 + 190} h${W * 0.5} v120 h${-W * 0.5} z`} fill={DESK.amber} stroke={INK} strokeWidth={4} />
        <text x={x0 + 40 + W * 0.25} y={y0 + 245} textAnchor="middle" fill={INK} fontFamily={VAZIR} fontWeight={800} fontSize={40}>نفت خام</text>
        <text x={x0 + 40 + W * 0.25} y={y0 + 290} textAnchor="middle" fill={INK} fontFamily={VAZIR} fontWeight={700} fontSize={26}>۱۵۹ لیتر</text>
        {/* the sight glass: the level of the oil */}
        <rect x={x0 + W - 92} y={y0 + 95} width={44} height={glassH} rx={20} fill="#0b1422" stroke={INK} strokeWidth={4} />
        <rect x={x0 + W - 86} y={gy} width={32} height={Math.max(0, y0 + 95 + glassH - gy - 6)} rx={14} fill="url(#dk-oil)" />
        <ellipse cx={x0 + W - 70} cy={gy} rx={16} ry={5} fill="#ffe6a6" opacity={0.9} />
        {Array.from({ length: 5 }, (_, i) => (
          <line key={i} x1={x0 + W - 96} x2={x0 + W - 84} y1={y0 + 95 + (glassH * (i + 1)) / 6} y2={y0 + 95 + (glassH * (i + 1)) / 6} stroke={DESK.paper} strokeWidth={3} />
        ))}
        {/* the top: the lid, the rim, two bungs */}
        <ellipse cx={x0 + W / 2} cy={y0} rx={W / 2} ry={ry} fill="#4a6284" stroke={INK} strokeWidth={5} />
        <ellipse cx={x0 + W / 2} cy={y0} rx={W / 2 - 16} ry={ry - 8} fill="#344a68" stroke="#22324a" strokeWidth={3} />
        <g transform={`translate(${x0 + W * 0.3} ${y0 - 4})`}>
          <ellipse rx={30} ry={10} fill="#22324a" stroke={INK} strokeWidth={3} />
          <path d="M-18 -4 L-9 -11 L9 -11 L18 -4 L9 3 L-9 3 Z" fill="#8aa1bf" stroke={INK} strokeWidth={2} />
        </g>
        <g transform={`translate(${x0 + W * 0.7} ${y0 + 4})`}>
          <ellipse rx={18} ry={7} fill="#22324a" stroke={INK} strokeWidth={3} />
          <circle r={6} fill="#8aa1bf" stroke={INK} strokeWidth={2} />
        </g>
        {/* the tap and its pour */}
        <path d={`M${x0 + W} ${y0 + H - 70} h40 v22 h-14 v14 h-26 z`} fill="url(#dk-brass)" stroke={INK} strokeWidth={4} />
        {pourK > 0 ? (
          <path d={`M${x0 + W + 30} ${y0 + H - 34} C${x0 + W + 40} ${y0 + H - 10}, ${x0 + W + 66} ${y0 + H}, ${x0 + W + 70} ${y0 + H + 12}`} fill="none" stroke="#c78a17" strokeWidth={14 * pourK} strokeLinecap="round" />
        ) : null}
        {/* filling from the top: a thin stream into the big bung */}
        {fillK > 0 ? <rect x={x0 + W * 0.3 - 6} y={y0 - 260} width={12 * fillK} height={258} rx={6} fill="url(#dk-oil)" /> : null}
        {/* the gloss: a hard highlight band (toon) */}
        <path d={`M${x0 + 46} ${y0 + 40} V${y0 + H - 20}`} stroke="#9fb4cf" strokeWidth={10} opacity={0.35} strokeLinecap="round" />
        {b.glow > 0 ? <rect x={x0 - 40} y={y0 - 70} width={W + 80} height={H + 140} rx={40} fill="none" stroke={DESK.amber} strokeWidth={8} opacity={b.glow * 0.9} filter="url(#dk-glow)" /> : null}
      </g>
    </svg>
  );
};

// ---------------- the gauge: a brass dial whose needle answers the words ----------------

const toAngle = (v: number) => -120 + 240 * Math.max(0, Math.min(1, v));
/** Where a road's letter stands on its needle, from the hub (inside the numerals' ring at R - 104 = 146). */
const KEY_R = 88;
export const Gauge: React.FC<PropProps> = ({ acts, f, width, label, needles }) => {
  const b = body(acts);
  if (!b.on) return null;
  const { level, from, t } = levelOf(acts, 2);
  const val = (x: number) => Math.max(0.05, Math.min(0.95, 0.2 + x * 0.15));
  // the needle springs to its value (small overshoot, settles in 18–24 f), and never stands quite still (a tremor)
  const s = spring({ frame: Math.max(0, t), fps: 30, config: { damping: 12, stiffness: 140, mass: 0.8 } });
  const v = t > 900 ? val(level) : val(from) + (val(level) - val(from)) * s;
  const tremor = Math.sin(f / 3.1) * 0.006 + Math.sin(f / 7.3) * 0.004;
  const R = 250;
  const cx = 320;
  const cy = 330;
  const arc = (a0: number, a1: number, r: number) => {
    const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const needle = (ang: number, color: string, len: number, key?: string, k = 1) => (
    <g transform={`rotate(${ang} ${cx} ${cy})`} opacity={k}>
      <path d={`M${cx - 9} ${cy + 46} L${cx} ${cy - len} L${cx + 9} ${cy + 46} Z`} fill={color} stroke={INK} strokeWidth={3} />
      <circle cx={cx} cy={cy + 52} r={16} fill={color} stroke={INK} strokeWidth={3} />
      {key ? (
        // review of #36 (4 Dec 2026): the road's letter sat in plain ink at ~110 px, on the numerals' ring (146 px); it
        // now stands on a disc of its road's colour inside that ring (88 px), upright, and never touches a numeral
        <g transform={`rotate(${-ang} ${cx} ${cy - KEY_R})`}>
          <circle cx={cx} cy={cy - KEY_R} r={22} fill={color} stroke={INK} strokeWidth={3} />
          <text x={cx} y={cy - KEY_R + 10} textAnchor="middle" fill={INK} fontFamily={VAZIR} fontWeight={800} fontSize={key.length > 1 ? 20 : 26}>
            {key}
          </text>
        </g>
      ) : null}
    </g>
  );
  return (
    <svg width={width} height={width * 0.9} viewBox="0 0 640 580" style={{ overflow: "visible" }}>
      <Defs />
      <g transform={`translate(0 ${b.y}) rotate(${b.rot} 320 540) translate(320 540) scale(${b.sx} ${b.sy}) translate(-320 -540)`}>
        <Shadow cx={cx} cy={560} rx={260} />
        {/* the bezel: brass ring, four screws with their slots */}
        <circle cx={cx} cy={cy} r={R + 38} fill="url(#dk-brass)" stroke={INK} strokeWidth={5} />
        <circle cx={cx} cy={cy} r={R + 14} fill="#3a2a0f" stroke={INK} strokeWidth={3} />
        {[45, 135, 225, 315].map((a) => {
          const x = cx + (R + 26) * Math.sin((a * Math.PI) / 180);
          const y = cy - (R + 26) * Math.cos((a * Math.PI) / 180);
          return (
            <g key={a}>
              <circle cx={x} cy={y} r={11} fill="#e8c77c" stroke={INK} strokeWidth={2.5} />
              <line x1={x - 7} y1={y - 3} x2={x + 7} y2={y + 3} stroke={INK} strokeWidth={2.5} />
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={R + 4} fill="url(#dk-face)" stroke={INK} strokeWidth={4} />
        {/* the scale: calm blue, amber, red at the far end (the meaning colours) */}
        <path d={arc(-120, -40, R - 34)} fill="none" stroke="#3da5ff" strokeWidth={26} />
        <path d={arc(-40, 40, R - 34)} fill="none" stroke={DESK.amber} strokeWidth={26} />
        <path d={arc(40, 120, R - 34)} fill="none" stroke="#ff4d40" strokeWidth={26} />
        {Array.from({ length: 51 }, (_, i) => {
          const a = toAngle(i / 50);
          const major = i % 5 === 0;
          const r0 = R - (major ? 70 : 58);
          const r1 = R - 50;
          const s0 = Math.sin((a * Math.PI) / 180);
          const c0 = Math.cos((a * Math.PI) / 180);
          return <line key={i} x1={cx + r0 * s0} y1={cy - r0 * c0} x2={cx + r1 * s0} y2={cy - r1 * c0} stroke={INK} strokeWidth={major ? 5 : 2} />;
        })}
        {[0, 2, 4, 6, 8, 10].map((n) => {
          const a = toAngle(n / 10);
          const r = R - 104;
          return (
            <text key={n} x={cx + r * Math.sin((a * Math.PI) / 180)} y={cy - r * Math.cos((a * Math.PI) / 180) + 12} textAnchor="middle" fill={INK} fontFamily={VAZIR} fontWeight={800} fontSize={34}>
              {"۰۱۲۳۴۵۶۷۸۹"[n] ?? "۱۰"}
            </text>
          );
        })}
        {label ? (
          <text x={cx} y={cy + 128} textAnchor="middle" fill="#3a3f4a" fontFamily={VAZIR} fontWeight={800} fontSize={36}>
            {label}
          </text>
        ) : null}
        {/* one needle a road (the decision's gauge) or the needle of the idea */}
        {needles?.length
          ? needles.map((n, i) => {
              const sp = spring({ frame: Math.max(0, n.t), fps: 30, config: { damping: 12, stiffness: 140, mass: 0.8 } });
              return n.t < 0 ? null : <React.Fragment key={i}>{needle(toAngle(0.02 + (n.to - 0.02) * sp + tremor * (i + 1)), n.color, R - 70 - i * 18, n.key, Math.min(1, n.t / 4))}</React.Fragment>;
            })
          : needle(toAngle(v + tremor), "#ff4d40", R - 64)}
        <circle cx={cx} cy={cy} r={24} fill="url(#dk-brass)" stroke={INK} strokeWidth={4} />
        <line x1={cx - 12} y1={cy} x2={cx + 12} y2={cy} stroke={INK} strokeWidth={3} />
        {/* the glass: one hard glare */}
        <path d={`M${cx - 170} ${cy - 150} Q${cx - 60} ${cy - 230} ${cx + 60} ${cy - 220}`} fill="none" stroke="#ffffff" strokeWidth={16} opacity={0.35} strokeLinecap="round" />
        {b.glow > 0 ? <circle cx={cx} cy={cy} r={R + 50} fill="none" stroke={DESK.amber} strokeWidth={8} opacity={b.glow * 0.9} filter="url(#dk-glow)" /> : null}
      </g>
    </svg>
  );
};

// ---------------- the wallet: bills slide in, or fly out ----------------

export const Wallet: React.FC<PropProps> = ({ acts, width }) => {
  const b = body(acts);
  if (!b.on) return null;
  const { level, from, t } = levelOf(acts, 3);
  const n = Math.max(0, Math.min(6, level));
  const nFrom = Math.max(0, Math.min(6, from));
  const bulge = interpolate(t, [0, 12], [nFrom, n], clamp) * 6;
  const x0 = 70;
  const y0 = 170;
  const W = 520;
  const H = 330;
  const bills = Array.from({ length: Math.max(n, nFrom) }, (_, i) => i);
  return (
    <svg width={width} height={width * 0.92} viewBox="0 0 660 600" style={{ overflow: "visible" }}>
      <Defs />
      <g transform={`translate(0 ${b.y}) rotate(${b.rot} 330 520) translate(330 520) scale(${b.sx} ${b.sy}) translate(-330 -520)`}>
        <Shadow cx={330} cy={y0 + H + 26} rx={290} />
        {/* the bills behind the front pocket: each one in its place, the newest last */}
        {bills.map((i) => {
          const isNew = n > nFrom && i === n - 1 && t < 14;
          const isGone = n < nFrom && i >= n;
          const dy = isNew ? interpolate(t, [0, 10], [-240, 0], { ...clamp, easing: Easing.out(Easing.cubic) }) : 0;
          const fx = isGone ? interpolate(t, [0, 18], [0, 260 + 60 * (i - n)], { ...clamp, easing: Easing.in(Easing.quad) }) : 0;
          const fy = isGone ? interpolate(t, [0, 18], [0, -420], { ...clamp, easing: Easing.out(Easing.quad) }) : 0;
          const fr = isGone ? interpolate(t, [0, 18], [0, 50], clamp) : 0;
          const go = isGone ? interpolate(t, [10, 20], [1, 0], clamp) : 1;
          if (!isGone && i >= n) return null;
          const bx = x0 + 300 + i * 18;
          const by = y0 - 70 + i * 6;
          return (
            <g key={i} opacity={go} transform={`translate(${fx} ${dy + fy}) rotate(${fr - 8 + i * 3} ${bx + 90} ${by + 60})`}>
              <rect x={bx} y={by} width={190} height={130} rx={6} fill="#6fb58a" stroke={INK} strokeWidth={3} />
              <rect x={bx + 10} y={by + 10} width={170} height={110} rx={4} fill="none" stroke="#2f6a4a" strokeWidth={2} />
              <ellipse cx={bx + 95} cy={by + 55} rx={30} ry={22} fill="#d6ead9" stroke="#2f6a4a" strokeWidth={2} />
            </g>
          );
        })}
        {/* the open wallet: leather, its stitching, card slots, the coin pocket's snap */}
        <rect x={x0} y={y0} width={W} height={H + bulge} rx={34} fill="url(#dk-leather)" stroke={INK} strokeWidth={5} />
        <rect x={x0 + 16} y={y0 + 16} width={W - 32} height={H + bulge - 32} rx={24} fill="none" stroke={DESK.amber} strokeWidth={3} strokeDasharray="12 9" />
        <line x1={x0 + W / 2} y1={y0 + 8} x2={x0 + W / 2} y2={y0 + H + bulge - 8} stroke="#2d190f" strokeWidth={6} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={x0 + 44} y={y0 + 54 + i * 62} width={196} height={70} rx={10} fill={["#3da5ff", DESK.amber, DESK.paper][i]} stroke={INK} strokeWidth={3} />
            {i === 0 ? <rect x={x0 + 64} y={y0 + 70} width={36} height={28} rx={5} fill="url(#dk-brass)" stroke={INK} strokeWidth={2} /> : null}
            <path d={`M${x0 + 36} ${y0 + 92 + i * 62} h212 v40 h-212 z`} fill="#5e3624" stroke={INK} strokeWidth={3} />
            <line x1={x0 + 46} x2={x0 + 238} y1={y0 + 102 + i * 62} y2={y0 + 102 + i * 62} stroke={DESK.amber} strokeWidth={2} strokeDasharray="8 7" />
          </g>
        ))}
        <path d={`M${x0 + W / 2 + 24} ${y0 + 110} h${W / 2 - 60} v${H + bulge - 150} h${-(W / 2 - 60)} z`} fill="#5e3624" stroke={INK} strokeWidth={4} />
        <circle cx={x0 + W - 70} cy={y0 + 170} r={16} fill="url(#dk-brass)" stroke={INK} strokeWidth={3} />
        <circle cx={x0 + W - 70} cy={y0 + 170} r={6} fill="#7a5719" />
        <text x={x0 + W * 0.75} y={y0 + H + bulge - 70} textAnchor="middle" fill={DESK.paper} fontFamily={VAZIR} fontWeight={800} fontSize={34} opacity={0.85}>
          {n === 0 ? "خالی" : ""}
        </text>
        {b.glow > 0 ? <rect x={x0 - 30} y={y0 - 120} width={W + 60} height={H + 170} rx={40} fill="none" stroke={DESK.amber} strokeWidth={8} opacity={b.glow * 0.9} filter="url(#dk-glow)" /> : null}
      </g>
    </svg>
  );
};

// ---------------- the signature: «مُهر دیوان» ----------------

/**
 * Divan's own move (a divan was the court that sealed every decree): on the question's first word a brass seal comes
 * down onto the desk (8 f, ease-in), presses (3 f, squash), lifts (10 f) and leaves an amber wax seal with «دیوان» and
 * the eight-pointed شمسه; three amber rings run out across the table from it. Its sound is a dry, low stamp. Used once
 * per Reel, on the decision question, never as decoration.
 */
export const Seal: React.FC<{ t: number; size?: number }> = ({ t, size = 300 }) => {
  if (t < -10) return null;
  const down = interpolate(t, [-10, -2], [-420, 0], { ...clamp, easing: Easing.in(Easing.cubic) });
  const lift = interpolate(t, [2, 12], [0, -520], { ...clamp, easing: Easing.in(Easing.cubic) });
  const press = interpolate(t, [-2, 0, 2, 5], [1, 0.9, 0.96, 1], clamp);
  const stampOn = t < 12;
  const wax = t >= 0 ? interpolate(t, [0, 3, 10], [0.4, 1.12, 1], clamp) : 0;
  const glow = t >= 0 ? interpolate(t, [0, 6, 30], [1, 1, 0.25], clamp) : 0;
  const r = size / 2;
  const star = (R: number, k: number) =>
    Array.from({ length: 16 }, (_, i) => {
      const a = (i * Math.PI) / 8;
      const rr = i % 2 ? R * k : R;
      return `${i ? "L" : "M"}${(rr * Math.sin(a)).toFixed(1)} ${(-rr * Math.cos(a)).toFixed(1)}`;
    }).join(" ") + "Z";
  return (
    <svg width={size * 3} height={size * 3} viewBox={`${-size * 1.5} ${-size * 1.5} ${size * 3} ${size * 3}`} style={{ overflow: "visible" }}>
      <Defs />
      {/* the rings on the table */}
      {t >= 0
        ? [0, 7, 14].map((d) => {
            const k = interpolate(t - d, [0, 26], [0, 1], clamp);
            return k > 0 && k < 1 ? <circle key={d} r={r * (1 + 2.2 * k)} fill="none" stroke={DESK.amber} strokeWidth={6 * (1 - k)} opacity={(1 - k) * 0.8} /> : null;
          })
        : null}
      {/* the wax: scalloped edge, a double ring, the شمسه, the name */}
      {wax > 0 ? (
        <g transform={`scale(${wax})`}>
          <circle r={r * 1.1} fill={DESK.amber} opacity={0.35 * glow} filter="url(#dk-glow)" />
          <path d={Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12; const rr = r * (i % 2 ? 0.95 : 1.02); return `${i ? "L" : "M"}${(rr * Math.sin(a)).toFixed(1)} ${(-rr * Math.cos(a)).toFixed(1)}`; }).join(" ") + "Z"} fill="url(#dk-wax)" stroke="#6d4508" strokeWidth={4} strokeLinejoin="round" />
          <circle r={r * 0.8} fill="none" stroke="#7a4c08" strokeWidth={4} />
          <circle r={r * 0.72} fill="none" stroke="#7a4c08" strokeWidth={2} />
          <path d={star(r * 0.66, 0.78)} fill="none" stroke="#9a6410" strokeWidth={2.5} opacity={0.7} />
          <text y={r * 0.17} textAnchor="middle" fill="#5a3606" fontFamily={VAZIR} fontWeight={800} fontSize={r * 0.5}>
            دیوان
          </text>
        </g>
      ) : null}
      {/* the brass stamp itself, coming down and lifting away */}
      {stampOn ? (
        <g transform={`translate(0 ${down + lift}) scale(${1 / press} ${press})`}>
          <rect x={-r * 0.95} y={-r * 0.3} width={r * 1.9} height={r * 0.3} rx={10} fill="url(#dk-brass)" stroke={INK} strokeWidth={4} />
          <path d={`M${-r * 0.35} ${-r * 0.3} L${-r * 0.22} ${-r * 1.2} L${r * 0.22} ${-r * 1.2} L${r * 0.35} ${-r * 0.3} Z`} fill="#5b3b22" stroke={INK} strokeWidth={4} />
          <circle cy={-r * 1.32} r={r * 0.3} fill="#6b4a2e" stroke={INK} strokeWidth={4} />
        </g>
      ) : null}
    </svg>
  );
};

// ---------------- the desk itself ----------------

/** Divan's night desk: a navy leather blotter with amber ledger lines and brass corners; a lamp's light drifts over it. */
export const DeskStage: React.FC<{ f: number }> = ({ f }) => {
  const sweep = 0.5 + 0.5 * Math.sin(f / 95);
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="desk-lamp" cx={0.2 + 0.6 * sweep} cy="0.42" r="0.55">
          <stop offset="0" stopColor="#2a3650" />
          <stop offset="1" stopColor={DESK.low} />
        </radialGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#desk-lamp)" />
      {/* ledger lines: the divan's register (and the map table's graticule, ruled) */}
      {Array.from({ length: 30 }, (_, i) => (
        <line key={i} x1={0} x2={1080} y1={i * 66 + ((((f * 0.15) % 66) + 66) % 66)} y2={i * 66 + ((((f * 0.15) % 66) + 66) % 66)} stroke={DESK.line} strokeWidth={2} />
      ))}
      <line x1={958} x2={958} y1={0} y2={1920} stroke="rgba(242,177,52,0.16)" strokeWidth={3} />
      <rect x={36} y={540} width={1008} height={880} rx={26} fill="rgba(10,16,30,0.45)" stroke="rgba(242,177,52,0.35)" strokeWidth={3} />
      {[
        [36, 540, 1],
        [1044, 540, -1],
        [36, 1420, 1],
        [1044, 1420, -1],
      ].map(([x, y, s], i) => (
        <path key={i} d={`M${x} ${y + (i < 2 ? 70 : -70)} L${x} ${y} L${x + 70 * s} ${y}`} fill="none" stroke="#c9963a" strokeWidth={8} strokeLinecap="round" />
      ))}
    </svg>
  );
};

/** The one hero object of a beat, by its id. */
export const DeskProp: React.FC<PropProps & { id: PropId }> = ({ id, ...p }) =>
  id === "banknotes" ? <BanknoteStack {...p} /> : id === "barrel" ? <Barrel {...p} /> : id === "gauge" ? <Gauge {...p} /> : id === "wallet" ? <Wallet {...p} /> : null;
