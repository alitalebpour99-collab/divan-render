// The Reels' sound effects, synthesized like the score (music.mjs): no sample, no licence, no download.
// Written once into public/sfx/ and committed; a Reel plays them at its own moments (kit.tsx, <Sfx>).
//   node sfx.mjs        writes public/sfx/{whoosh,hit,tick,pop,rise,swish,badge,thunk,riffle,glug,needle,zip,stamp}.wav and src/sound-code.json
import fs from "node:fs";
import path from "node:path";
import { cueSamples } from "./src/badge-cue.mjs";

/**
 * The sound code (the owner, 6 November 2026): what a moment of a Reel does
 * says which sound it makes, the same in every template, so the ear learns it.
 * A thing moves in or out: whoosh. A label lands: pop. A number counts: tick.
 * The answer shows: hit. The moment before it: rise. The compositions read it
 * from src/sound-code.json, which this script writes beside the sounds
 * (kit.tsx, <Cue>).
 */
export const CODE = Object.freeze({ move: "whoosh", label: "pop", count: "tick", reveal: "hit", preReveal: "rise" });

const RATE = 44100;
const TAU = Math.PI * 2;

// a small fixed noise source, so the files come out the same every time
let seed = 7;
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 31 - 1;
};

function wav(L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  let peak = 0;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak > 0 ? 0.89 / peak : 1;
  for (let i = 0; i < n; i += 1) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * k)) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * k)) * 32767), 46 + i * 4);
  }
  return buf;
}

const make = (seconds) => [new Float32Array(Math.round(seconds * RATE)), new Float32Array(Math.round(seconds * RATE))];

/** Air moving past: noise through a band that sweeps up then down, panned across. */
function whoosh(seconds = 0.55) {
  const [L, R] = make(seconds);
  let lp = 0;
  let bp = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / L.length;
    const env = Math.sin(Math.PI * t) ** 1.6;
    // a simple two-pole filter whose centre sweeps 400 Hz → 2.6 kHz → 900 Hz
    const f = 400 + 2200 * Math.sin(Math.PI * Math.min(1, t * 1.25));
    const c = 2 * Math.sin((Math.PI * f) / RATE);
    const x = noise();
    lp += c * bp;
    bp += c * (x - lp - 0.35 * bp);
    const s = bp * env;
    const pan = t;
    L[i] = s * (1 - pan * 0.6);
    R[i] = s * (0.4 + pan * 0.6);
  }
  return wav(L, R);
}

/** A low, soft impact: a falling sine with a short click on top, for a figure that lands. */
function hit(seconds = 0.9) {
  const [L, R] = make(seconds);
  let phase = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const f = 52 + 90 * Math.exp(-t * 18);
    phase += (TAU * f) / RATE;
    const body = Math.sin(phase) * Math.exp(-t * 5.5);
    const click = noise() * Math.exp(-t * 160) * 0.5;
    const s = body + click;
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** A dry tick, for a counter or a reordering. */
function tick(seconds = 0.08) {
  const [L, R] = make(seconds);
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const s = (Math.sin(TAU * 2400 * t) * 0.6 + noise() * 0.4) * Math.exp(-t * 90);
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** A round blip that rises a little, for something that appears. */
function pop(seconds = 0.22) {
  const [L, R] = make(seconds);
  let phase = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const f = 520 + 380 * (1 - Math.exp(-t * 40));
    phase += (TAU * f) / RATE;
    const s = Math.sin(phase) * Math.exp(-t * 22) * Math.min(1, t * 400);
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** A rise before a reveal: noise and a tone that climb together and stop. */
function rise(seconds = 1.2) {
  const [L, R] = make(seconds);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / L.length;
    const env = t ** 2.2 * (t < 0.97 ? 1 : (1 - t) / 0.03);
    const f = 180 + 900 * t * t;
    phase += (TAU * f) / RATE;
    lp += 0.08 * (noise() - lp);
    const s = (Math.sin(phase) * 0.5 + lp * 2.2) * env;
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** A short, bright swish, for a quick change of card. */
function swish(seconds = 0.3) {
  const [L, R] = make(seconds);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / L.length;
    const x = noise();
    hp = 0.92 * (hp + x - prev);
    prev = x;
    const s = hp * Math.sin(Math.PI * t) ** 2;
    L[i] = s * (1 - t * 0.5);
    R[i] = s * (0.5 + t * 0.5);
  }
  return wav(L, R);
}

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const out = path.join(here, "public", "sfx");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(here, "src", "sound-code.json"), `${JSON.stringify(CODE, null, 1)}\n`);
console.log("src/sound-code.json", JSON.stringify(CODE));
/** The badge's sound (owner 2026-11-16): Divan's flavour of the shared badge cue (src/badge-cue.mjs), a restrained brass tick. */
function badge() {
  const pcm = cueSamples("divan", { sr: RATE });
  return wav(pcm, pcm);
}

// ---- the desk's objects (owner, 3 Dec 2026: each object acts on its word, with its own sound; acts.ts) ----

/** A landing on the desk: a low sine 70–110 Hz with a 70 ms decay and a soft click (ahura-object-detail-3d §10). */
function thunk(seconds = 0.35) {
  const [L, R] = make(seconds);
  let phase = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const f = 70 + 40 * Math.exp(-t * 30);
    phase += (TAU * f) / RATE;
    const s = Math.sin(phase) * Math.exp(-t / 0.07) + noise() * Math.exp(-t * 220) * 0.35;
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** Paper counted: a fast train of tiny dry clicks that slows down (a bundle riffled). */
function riffle(seconds = 0.5) {
  const [L, R] = make(seconds);
  let next = 0;
  let gap = 0.012;
  let env = 0;
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    if (t >= next) {
      env = 1;
      next = t + gap;
      gap *= 1.09;
    }
    env *= 0.993;
    const x = noise();
    hp = 0.85 * (hp + x - prev);
    prev = x;
    const s = hp * env * (1 - t / seconds);
    L[i] = s * 0.9;
    R[i] = s;
  }
  return wav(L, R);
}

/** Thick liquid: low bubbles whose pitch wobbles, under a soft noise bed (oil poured or filled). */
function glug(seconds = 0.7) {
  const [L, R] = make(seconds);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const bub = (t * 9) % 1;
    const f = 120 + 160 * bub * bub;
    phase += (TAU * f) / RATE;
    lp += 0.03 * (noise() - lp);
    const env = Math.sin(Math.PI * Math.min(1, t / seconds)) ** 0.8;
    const s = (Math.sin(phase) * Math.exp(-bub * 5) * 0.8 + lp * 1.6) * env;
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** A needle swinging: a short ratchet of metal ticks that slows as it settles. */
function needle(seconds = 0.45) {
  const [L, R] = make(seconds);
  let next = 0;
  let gap = 0.02;
  let env = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    if (t >= next) {
      env = 1;
      next = t + gap;
      gap *= 1.22;
    }
    env *= 0.985;
    const s = (Math.sin(TAU * 3100 * t) * 0.5 + noise() * 0.5) * env;
    L[i] = s;
    R[i] = s * 0.85;
  }
  return wav(L, R);
}

/** A zip: dense ticks whose rate rises (a wallet opened, bills pulled). */
function zip(seconds = 0.32) {
  const [L, R] = make(seconds);
  let next = 0;
  let env = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const rate = 90 + 260 * (t / seconds);
    if (t >= next) {
      env = 1;
      next = t + 1 / rate;
    }
    env *= 0.97;
    const s = noise() * env * Math.sin(Math.PI * (t / seconds));
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

/** «مُهر دیوان»: a dry, low stamp on wood with a short paper crack (the seal pressed). */
function stamp(seconds = 0.5) {
  const [L, R] = make(seconds);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < L.length; i += 1) {
    const t = i / RATE;
    const f = 58 + 70 * Math.exp(-t * 40);
    phase += (TAU * f) / RATE;
    lp += 0.25 * (noise() - lp);
    const s = Math.sin(phase) * Math.exp(-t / 0.09) + lp * Math.exp(-t * 60) * 1.4 + noise() * Math.exp(-t * 400) * 0.4;
    L[i] = s;
    R[i] = s;
  }
  return wav(L, R);
}

const all = { whoosh: whoosh(), hit: hit(), tick: tick(), pop: pop(), rise: rise(), swish: swish(), badge: badge(), thunk: thunk(), riffle: riffle(), glug: glug(), needle: needle(), zip: zip(), stamp: stamp() };
for (const [name, bytes] of Object.entries(all)) {
  fs.writeFileSync(path.join(out, `${name}.wav`), bytes);
  console.log(`${name}.wav`, `${Math.round(bytes.length / 1024)} KB`);
}
