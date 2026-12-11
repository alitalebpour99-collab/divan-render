// The desk's objects and what they do on the narrator's words (owner, 3 Dec 2026: «کارت‌ها و آیکون‌ها ریزند، بورد
// زیاد ثابت می‌ماند؛ آبجکت‌ها بزرگ و پرجزئیات: دسته‌های اسکناس، بشکه، عقربه، کیف پول؛ هر کدام روی کلمهٔ راوی، ±۰٫۳ ثانیه، با افکت»).
//
// Pure (no React): the renderer draws what this says, the checks and the tests read the same list. A beat that shows
// a picture of its own (a road, a figure, the gauge, and on the desk the hook and a map beat with no geography) gets
// ONE hero object, chosen from what its line is about; the object then acts on the words of that line:
//   enter  on the beat's first word: it drops in and squashes (ahura-object-detail-3d §4)
//   rise   on a word of growth («افزایش»، «گران»، «بالا»، «برابر»…): the stack grows, the barrel fills, the needle swings up
//   fall   on a word of loss («کاهش»، «افت»، «نصف»…): bundles fly off, the barrel drains, the needle drops, the wallet empties
//   show   on the object's own noun («دلار»، «نفت»…): a highlight pulse (one at a time, never decoration)
//   nudge  when nothing else happened for 1.5 s: a small move on the next word, so the board is never still
// Every act starts on the frame its word starts (so it is inside ±0.3 s by construction; tests/acts.test.mjs checks)
// and carries its own sound. The poll gets Divan's signature, «مُهر دیوان» (the seal), on the question's first word.
import { MAP_TEMPLATES } from "./templates";
import type { Beat, Mark, ObjectId, ReelContent, Storyboard } from "./types";

export type PropId = "banknotes" | "barrel" | "gauge" | "wallet" | "seal";
export type Verb = "enter" | "rise" | "fall" | "show" | "nudge" | "stamp";
export type ActSfx = "thunk" | "riffle" | "glug" | "needle" | "zip" | "stamp" | "tick";
export type Act = { prop: PropId; verb: Verb; beat: number; word: string; /** when the word is said (s) */ word_at: number; /** the frame the act starts */ frame: number; sfx: ActSfx };

/** How far an act may be from its word (owner: ±0.3 s). */
export const ACT_TOLERANCE_S = 0.3;
/** The longest a shown object may stand without acting (frames): 1.5 s. */
export const MAX_STILL = 45;
/** Acts closer than this (frames) are one act (a word's second noun does not restart the move). */
const MIN_GAP = 12;

const LEX: Record<Exclude<PropId, "seal">, RegExp> = {
  banknotes: /دلار|تومان|ریال|اسکناس|پول|ارز|یورو|میلیارد|بودجه|درآمد|نقدینگی|سکه/,
  barrel: /نفت|بشکه|بنزین|گازوئیل|سوخت|صادرات|پالایش|برنت|نفتکش/,
  gauge: /احتمال|ریسک|خطر|فشار|شاخص|تورم|نرخ|سطح|اندازه|درصد/,
  wallet: /جیب|خانوار|حقوق|دستمزد|خرید|سفره|معیشت|مردم|قدرت|هزینه|پس‌انداز|کیف/,
};
// a word that starts with one of these (the narrator's words, punctuation off)
const UP = /^(افزایش|بالا|رشد|گران|بیشتر|برابر|رکورد|جهش|اوج|صعود|زیاد)/;
const DOWN = /^(کاهش|پایین|افت|ارزان|کمتر|کوچک|سقوط|نصف|ریزش|خالی|تمام|کم$)/;
/** a wallet's words of price: dearer means a thinner wallet */
const DEARER = /^(گران|تورم|هزینه)/;
const clean = (w: string) => w.replace(/[«»،؛.!؟?:()\[\]"'…\-]/g, "").trim();

/** Which object a text is about (the first one whose words it uses), or null. */
export function propOfText(text: string): Exclude<PropId, "seal"> | null {
  let best: { p: Exclude<PropId, "seal">; i: number } | null = null;
  for (const p of Object.keys(LEX) as Exclude<PropId, "seal">[]) {
    const m = LEX[p].exec(text);
    if (m && (!best || m.index < best.i)) best = { p, i: m.index };
  }
  return best?.p ?? null;
}
const OF_ROAD: Partial<Record<ObjectId, Exclude<PropId, "seal">>> = { banknote: "banknotes", barrel: "barrel", tanker: "barrel", pipeline: "barrel", scale: "gauge", shield: "gauge", mine: "gauge" };

const GEO_MARKS = new Set<Mark["kind"]>(["object", "pins", "marker", "callout", "measure", "comet", "dashed", "claim", "lane", "hatch", "share", "flag"]);
/**
 * Whether a Reel is about a place (owner, 3 Dec 2026: «نقشه فقط وقتی موضوع جغرافیایی است»): a map template, a beat
 * that names states at a table, or any mark that stands somewhere (a thing, a disc, a line, a pin, two or more states
 * filled). A Reel about a price, a figure or a choice with no place is drawn on the desk, without a map.
 */
export function isGeographic(c: ReelContent): boolean {
  if (c.room === "map") return true;
  if (c.room === "desk") return false;
  if (MAP_TEMPLATES.includes(c.template)) return true;
  if (c.beats.some((b) => b.kind === "flags" || b.kind === "demand" || (b.kind === "chart" && b.chart.place) || (b.kind === "road" && b.look))) return true;
  const marks = c.beats.flatMap((b) => (b.kind === "hook" || b.kind === "map" ? (b.marks ?? []) : b.kind === "road" ? (b.marks ?? []) : []));
  if (marks.some((m) => GEO_MARKS.has(m.kind))) return true;
  return new Set(marks.filter((m) => m.kind === "fill").map((m) => (m as { a3: string }).a3)).size >= 2;
}

const textOfBeat = (b: Beat): string =>
  [b.say ?? "", b.kind === "hook" ? `${b.title} ${b.sub ?? ""}` : "", b.kind === "number" ? `${b.big} ${b.unit} ${b.text}` : "", b.kind === "road" ? `${b.road.title} ${b.road.cost}` : "", b.kind === "map" ? b.caption ?? "" : "", b.kind === "chart" ? `${b.chart.title} ${b.chart.unit}` : ""].join(" ");

/** The Reel's own object: what the hook (or, failing that, the first beat that names one) is about. */
export function reelProp(c: ReelContent): Exclude<PropId, "seal"> {
  for (const b of c.beats) {
    if (b.kind === "road" && OF_ROAD[b.road.object]) return OF_ROAD[b.road.object]!;
    const p = propOfText(textOfBeat(b));
    if (p) return p;
  }
  return "gauge";
}

/** The hero object of one beat, or null when the beat shows none (a map beat on the map, the chart's pen, flags). */
export function beatProp(c: ReelContent, b: Beat, desk: boolean): PropId | null {
  switch (b.kind) {
    case "poll":
      return "seal";
    case "gauge":
      // on the map the gauge is the riders on the roads' lines (Reel.tsx GaugePic); on the desk it is the big dial
      return desk ? "gauge" : null;
    case "number":
      return propOfText(textOfBeat(b)) ?? reelProp(c);
    case "road":
      // a road on the map is its line: the object stays off it
      return b.look ? null : OF_ROAD[b.road.object] ?? propOfText(textOfBeat(b)) ?? reelProp(c);
    case "hook":
    case "map":
      return desk ? propOfText(textOfBeat(b)) ?? reelProp(c) : null;
    default:
      return null;
  }
}

const SFX: Record<PropId, Partial<Record<Verb, ActSfx>> & { base: ActSfx }> = {
  banknotes: { base: "riffle", enter: "thunk" },
  barrel: { base: "glug", enter: "thunk", show: "tick", nudge: "tick" },
  gauge: { base: "needle", enter: "thunk" },
  wallet: { base: "zip", enter: "thunk", show: "tick", nudge: "tick" },
  seal: { base: "stamp" },
};
const sfxOf = (p: PropId, v: Verb): ActSfx => SFX[p][v] ?? SFX[p].base;

/** Every act of a Reel, in order: what object, what it does, on which word, on which frame, with which sound. */
export function actsOf(c: ReelContent, sb: Storyboard): Act[] {
  const desk = !isGeographic(c);
  const out: Act[] = [];
  const fps = sb.fps;
  c.beats.forEach((b, bi) => {
    const prop = beatProp(c, b, desk);
    if (!prop) return;
    const ws = sb.words.filter((w) => w.cue === b.cue);
    const shots = sb.shots.filter((s) => s.beat === bi);
    if (!shots.length) return;
    const start = Math.round(shots[0].start * fps);
    const end = Math.round((shots[shots.length - 1].start + shots[shots.length - 1].dur) * fps);
    const mine: Act[] = [];
    const push = (verb: Verb, w: { text: string; at: number }) => {
      const frame = Math.round(w.at * fps);
      if (frame < start || frame >= end) return;
      if (mine.length && frame - mine[mine.length - 1].frame < MIN_GAP) return;
      mine.push({ prop, verb, beat: bi, word: w.text, word_at: +w.at.toFixed(3), frame, sfx: sfxOf(prop, verb) });
    };
    if (prop === "seal") {
      // the seal presses on the question's first word (or the beat's first frame when nobody reads it)
      const w = ws[0] ?? { text: b.kind === "poll" ? b.q.split(/\s+/)[0] : "", at: (start + 8) / fps };
      push("stamp", w);
      out.push(...mine);
      return;
    }
    // the hook's object is on the first frame (the event from frame 0): its entrance is the first word, at frame 0–3
    const first = ws[0] ?? { text: "", at: (start + 4) / fps };
    push("enter", first);
    for (const w of ws.slice(1)) {
      const t = clean(w.text);
      if (!t) continue;
      if (prop === "wallet" && DEARER.test(t)) push("fall", w);
      else if (UP.test(t)) push("rise", w);
      else if (DOWN.test(t)) push("fall", w);
      else if (LEX[prop as Exclude<PropId, "seal">]?.test(t) || /^[0-9۰-۹]/.test(t)) push("show", w);
    }
    // never still for more than 1.5 s while the object is on screen: a nudge on the word nearest the middle of a gap
    const filled: Act[] = [];
    const marks = [...mine];
    const stops = [...marks.map((a) => a.frame), end];
    let prev = marks[0]?.frame ?? start;
    for (let i = 1; i < stops.length; i += 1) {
      let gapEnd = stops[i];
      while (gapEnd - prev > MAX_STILL) {
        const target = prev + Math.min(MAX_STILL - 6, Math.round((gapEnd - prev) / 2));
        const cand = ws.filter((w) => Math.round(w.at * fps) > prev + MIN_GAP - 1 && Math.round(w.at * fps) <= prev + MAX_STILL);
        const pick = cand.sort((a, z) => Math.abs(a.at * fps - target) - Math.abs(z.at * fps - target))[0];
        // no word to hang it on (a silent stretch): the nudge falls on the beat's clock instead, with a soft tick
        const frame = pick ? Math.round(pick.at * fps) : target;
        filled.push({ prop, verb: "nudge", beat: bi, word: pick ? pick.text : "", word_at: pick ? +pick.at.toFixed(3) : +(frame / fps).toFixed(3), frame, sfx: "tick" });
        prev = frame;
      }
      prev = stops[i];
    }
    out.push(...[...mine, ...filled].sort((a, z) => a.frame - z.frame));
  });
  return out;
}

/** The acts of one beat up to frame f, with frames since each (the renderer's input). */
export function actsAt(acts: Act[], beat: number, f: number): { verb: Verb; t: number }[] {
  return acts.filter((a) => a.beat === beat && a.frame <= f).map((a) => ({ verb: a.verb, t: f - a.frame }));
}

/** The level an object has reached after its acts (start 1: rise +1, fall −1, floor 0), and how far into the last change. */
export function levelOf(list: { verb: Verb; t: number }[], start = 2): { level: number; from: number; t: number } {
  let level = start;
  let from = start;
  let t = 999;
  for (const a of list) {
    if (a.verb !== "rise" && a.verb !== "fall") continue;
    from = level;
    level = Math.max(0, level + (a.verb === "rise" ? 1 : -1));
    t = a.t;
  }
  return { level, from, t };
}

/** The checks of the acts (checks.ts adds them to the storyboard's). */
export function actProblems(c: ReelContent, sb: Storyboard, acts = actsOf(c, sb)): string[] {
  const out: string[] = [];
  for (const a of acts) if (a.word && Math.abs(a.frame / sb.fps - a.word_at) > ACT_TOLERANCE_S) out.push(`${a.prop} ${a.verb} at ${(a.frame / sb.fps).toFixed(2)} s, its word «${a.word}» at ${a.word_at} s`);
  for (const a of acts) if (!a.sfx) out.push(`${a.prop} ${a.verb} without a sound`);
  const desk = !isGeographic(c);
  c.beats.forEach((b, bi) => {
    const prop = beatProp(c, b, desk);
    if (!prop || prop === "seal") return;
    const shots = sb.shots.filter((s) => s.beat === bi);
    // review of #36 (4 Dec 2026): a beat the director gave no shot (or a storyboard from another source) is a problem
    // to report, never a crash of the whole check (shots[-1] was read here)
    if (!shots.length) {
      out.push(`beat ${bi} (${b.kind}): its ${prop} has no shot to act in`);
      return;
    }
    const mine = acts.filter((a) => a.beat === bi);
    if (!mine.length) out.push(`beat ${bi} (${b.kind}): its ${prop} never acts`);
    const end = Math.round((shots[shots.length - 1].start + shots[shots.length - 1].dur) * sb.fps);
    const stops = [...mine.map((a) => a.frame), end];
    for (let i = 1; i < stops.length; i += 1) if (stops[i] - stops[i - 1] > MAX_STILL + 1) out.push(`beat ${bi}: its ${prop} stands still ${((stops[i] - stops[i - 1]) / sb.fps).toFixed(1)} s`);
  });
  return out;
}
