// Narration-driven visuals and subtitles (Ali, 11 Dec 2026: «ویدیوی دیوان انگار همه‌اش یک ویدیو است و ربط خاصی به
// حرف راوی ندارد … زیرنویس‌ها درست‌تر و کامل‌تر باشند»). Pure: the site runs it on a draft (guessed word times, before
// the voice is paid for) and the renderer again on the real word times.
//
// 1. planIntents: every clause the narrator says gets its own visual beat, timed to its word: a place named → the map
//    camera flies there and the place lights up; a number → it counts (or a year appears); a ship, a mine, money… →
//    its object enters; two sides → a split; a question or a decision → its card. A writer may set the intents itself
//    (beat.visuals); the rest are read from the words.
// 2. narrationProblems: a clause with no visual beat, or a stretch of narration with no new picture for over 2 s,
//    fails the plan (checks.ts «narration»), before any paid step.
// 3. subtitlePages: the WHOLE narration as phrase lines (cut at punctuation and phrase boundaries, never mid-phrase),
//    each word lit on its own time; subtitleProblems checks coverage 100 %, drift ≤ 80 ms and Persian digits.
// 4. faText: Persian digits everywhere on screen («1,288» → «۱٬۲۸۸», «4.5» → «۴٫۵»).
import type { Beat, Mark, ReelContent, Storyboard } from "./types";
import { CAPITALS } from "../map-engine/capitals";
import { NAMES_FA, PLACES_FA, SEA_PLACES_FA } from "../map-engine/names";
import { country } from "../map-engine/world";

export type IntentKind = "place" | "number" | "object" | "split" | "card" | "decision";
/** How the beat is shown: the map camera + a ring (place), the beat's own picture, the header, an AI plate, a map mark, or a drawn overlay. */
export type IntentVia = "map" | "beat" | "title" | "plate" | "mark" | "overlay" | "poll";
export type Intent = {
  beat: number;
  cue: string;
  clause: number;
  /** index into sb.words of the anchor word */
  word: number;
  /** seconds from the Reel's start: when the anchor word is said */
  at: number;
  kind: IntentKind;
  via: IntentVia;
  /** what the overlay writes (Persian digits) */
  text: string;
  lon?: number;
  lat?: number;
  value?: number;
  decimals?: number;
  year?: boolean;
  /** an amount (≥ 10) is drawn as a pile of tokens as it counts */
  pile?: string;
  /** seconds: when the clause says the pile is destroyed or cleared («نابود شد»): its tokens go out */
  clearAt?: number;
  /** seconds: when the clause says they were found («پیدا»): the sweep that starts when the count ends reaches its end here */
  foundAt?: number;
  /** narration-1211 r4: how a beat that covers the art zone keeps moving after its own animation ends and before the next
   *  word-anchored beat (a held picture otherwise): "sweep-drift" = a one-way sweep from the count's end to «پیدا»
   *  plus a slow camera push and drift over the field */
  hold?: "sweep-drift" | "elapse" | "sail";
  /** constant-set-1212: seconds until which this beat's own motion keeps the shot changing (a hold-motion: the sweep
   *  and drift over a pile, months elapsing on a time bar, a ship sailing a route), so no cut is needed to keep the beat */
  holdUntil?: number;
  object?: string;
  side?: number;
  color?: string;
  /** the beat's mark this intent brings in on its word */
  mark?: number;
};
/** A writer's own visual intent for a word of the line (optional; planIntents reads the rest from the words). */
export type Visual = { word: string; show: IntentKind; text?: string; lon?: number; lat?: number; object?: string };
export type Clause = { beat: number; cue: string; n: number; from: number; to: number; at: number; end: number; text: string };

// ---------- Persian text ----------
const FA = "۰۱۲۳۴۵۶۷۸۹";
/** On-screen text with Persian digits: «1,288» → «۱٬۲۸۸», «4.5» → «۴٫۵», «1991» → «۱۹۹۱». Latin words are left alone. */
export function faText(s: string | undefined): string {
  if (s === undefined || s === null) return s as unknown as string;
  return String(s)
    .replace(/(\d)[,٬](?=\d{3}\b)/g, "$1٬")
    .replace(/(\d)\.(?=\d)/g, "$1٫")
    .replace(/[0-9]/g, (d) => FA[Number(d)])
    .replace(/([۰-۹])[,](?=[۰-۹]{3})/g, "$1٬")
    .replace(/([۰-۹])\/(?=[۰-۹])/g, "$1٫");
}
export const hasLatinDigit = (s: string | undefined) => /[0-9]/.test(String(s ?? ""));
/** A number as the screen writes it: Persian digits, «٬» between thousands, «٫» before decimals. */
export function faNumber(v: number, decimals = 0): string {
  const [i, d] = Math.abs(v).toFixed(decimals).split(".");
  const grouped = i.length > 3 ? i.replace(/\B(?=(\d{3})+(?!\d))/g, "٬") : i;
  return faText((v < 0 ? "-" : "") + grouped + (d ? "." + d : "")).replace(".", "٫");
}

/** Every string the content draws, with Persian digits (the renderer draws only these; checks.ts «digits» reads them). */
export function faContent(c: ReelContent): ReelContent {
  const t = faText;
  const mark = (m: Mark): Mark => (m.kind === "callout" ? { ...m, bold: t(m.bold), sub: m.sub === undefined ? m.sub : t(m.sub) } : m.kind === "label" ? { ...m, t: t(m.t) } : m.kind === "share" ? { ...m, label: t(m.label) } : m);
  const beat = (b: Beat): Beat => {
    switch (b.kind) {
      case "hook":
        return { ...b, title: t(b.title), sub: b.sub === undefined ? b.sub : t(b.sub), marks: b.marks?.map(mark), legend: b.legend?.map((x) => ({ ...x, text: t(x.text) })) };
      case "map":
        return { ...b, caption: b.caption === undefined ? b.caption : t(b.caption), source: b.source === undefined ? b.source : t(b.source), marks: b.marks.map(mark), legend: b.legend?.map((x) => ({ ...x, text: t(x.text) })) };
      case "number":
        return { ...b, big: t(b.big), unit: t(b.unit), text: t(b.text), source: t(b.source) };
      case "chart":
        return { ...b, chart: { ...b.chart, title: t(b.chart.title), unit: t(b.chart.unit), first: t(b.chart.first), last: t(b.chart.last), source: t(b.chart.source) } };
      case "road":
        return { ...b, road: { ...b.road, title: t(b.road.title), cost: t(b.road.cost), source: t(b.road.source) }, marks: b.marks?.map(mark) };
      case "gauge":
        return { ...b, label: t(b.label), ends: [t(b.ends[0]), t(b.ends[1])], roads: b.roads.map((r) => ({ ...r, title: t(r.title), cost: t(r.cost), source: t(r.source) })) };
      case "poll":
        return { ...b, q: t(b.q), chip: t(b.chip), options: b.options.map((o) => ({ ...o, title: t(o.title) })) };
      case "demand":
        return { ...b, wants: t(b.wants), source: t(b.source), marks: b.marks?.map(mark) };
      case "flags":
        return { ...b, title: t(b.title) };
    }
  };
  return { ...c, kicker: t(c.kicker), date: t(c.date), beats: c.beats.map(beat) };
}

/** A word for matching: no harakat, no ZWNJ, no punctuation, one form of ی/ک/ه. */
export const norm = (w: string) =>
  String(w ?? "")
    .replace(/[ً-ْٰـٔ]/g, "")
    .replace(/‌/g, "")
    .replace(/[.,،؛:!?؟«»"()[\]…\-–—]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .trim();
const ENDS = /[،؛:.؟!?]$/;

// ---------- clauses ----------
type W = { text: string; at: number; end: number; cue: string };
/** A line cut into clauses at «، ؛ : . ؟ !»; a clause of one or two words joins the next (or the one before, at the end). */
export function clausesOf(sb: Pick<Storyboard, "words">, c: ReelContent): Clause[] {
  const out: Clause[] = [];
  c.beats.forEach((b, bi) => {
    const idx = sb.words.map((w, j) => (w.cue === b.cue ? j : -1)).filter((j) => j >= 0);
    if (!idx.length) return;
    let parts: number[][] = [];
    let cur: number[] = [];
    for (const j of idx) {
      cur.push(j);
      if (ENDS.test(sb.words[j].text)) {
        parts.push(cur);
        cur = [];
      }
    }
    if (cur.length) parts.push(cur);
    const merged: number[][] = [];
    for (const p of parts) {
      if (merged.length && merged[merged.length - 1].length < 3) merged[merged.length - 1] = [...merged[merged.length - 1], ...p];
      else merged.push(p);
    }
    if (merged.length > 1 && merged[merged.length - 1].length < 3) {
      const last = merged.pop()!;
      merged[merged.length - 1] = [...merged[merged.length - 1], ...last];
    }
    parts = merged;
    parts.forEach((p, n) => out.push({ beat: bi, cue: b.cue, n, from: p[0], to: p[p.length - 1] + 1, at: sb.words[p[0]].at, end: sb.words[p[p.length - 1]].end, text: p.map((j) => sb.words[j].text).join(" ") }));
  });
  return out;
}

// ---------- numbers said in words ----------
const ONES: Record<string, number> = { یک: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10, یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, پونزده: 15, شانزده: 16, هفده: 17, هجده: 18, هیجده: 18, نوزده: 19 };
const TENS: Record<string, number> = { بیست: 20, سی: 30, چهل: 40, پنجاه: 50, شصت: 60, هفتاد: 70, هشتاد: 80, نود: 90 };
const HUNDREDS: Record<string, number> = { صد: 100, یکصد: 100, دویست: 200, سیصد: 300, چهارصد: 400, پانصد: 500, پونصد: 500, ششصد: 600, هفتصد: 700, هشتصد: 800, نهصد: 900 };
const BIG: Record<string, number> = { هزار: 1000, میلیون: 1e6, میلیارد: 1e9 };
const numWord = (w: string): number | null => {
  const x = norm(w);
  if (/^[0-9۰-۹][0-9۰-۹٬,.٫]*$/.test(x)) {
    const v = Number(x.replace(/[۰-۹]/g, (d) => String(FA.indexOf(d))).replace(/[٬,]/g, "").replace("٫", "."));
    return Number.isFinite(v) ? v : null;
  }
  const one = ONES[x] ?? TENS[x] ?? HUNDREDS[x] ?? BIG[x];
  if (one !== undefined) return one;
  // a compound written as one word («چهل‌ونه», «سی‌وپنج»): every part a number
  const parts = String(w ?? "").replace(/[.,،؛:!?؟«»]/g, "").split(/\u200cو\u200c?|و\u200c/).map(norm).filter(Boolean);
  if (parts.length > 1 && parts.every((q) => (ONES[q] ?? TENS[q] ?? HUNDREDS[q]) !== undefined)) return parts.reduce((t, q) => t + (ONES[q] ?? TENS[q] ?? HUNDREDS[q]), 0);
  return null;
};
const SEASONS = new Set(["سال", "تابستان", "زمستان", "بهار", "پاییز", "پائیز"]);
/** A number said from word i on: its value, its last word, whether «و نیم» followed its unit, the unit word. */
export function readNumber(words: string[], i: number): { value: number; to: number; unit?: string; unitAt?: number; decimals: number } | null {
  if (numWord(words[i]) === null) return null;
  let total = 0;
  let small = 0;
  let j = i;
  let last = i;
  for (;;) {
    const v = numWord(words[j]);
    if (v === null) break;
    if (v >= 1000) {
      total += Math.max(1, small) * v;
      small = 0;
    } else small += v;
    last = j;
    if (ENDS.test(words[j])) break;
    if (norm(words[j + 1]) === "و" && words[j + 2] !== undefined && numWord(words[j + 2]) !== null) j += 2;
    else break;
  }
  let value = total + small;
  let decimals = Number.isInteger(value) ? 0 : 1;
  const to = last + 1;
  let unit: string | undefined;
  let unitAt: number | undefined;
  if (!ENDS.test(words[last]) && words[to] && numWord(words[to]) === null && norm(words[to]) !== "و") {
    unit = norm(words[to]);
    unitAt = to;
    // «چهار ماه و نیم»: the half comes after the unit
    if (!ENDS.test(words[to]) && norm(words[to + 1]) === "و" && norm(words[to + 2]) === "نیم") {
      value += 0.5;
      decimals = 1;
    }
  } else if (norm(words[to]) === "و" && norm(words[to + 1]) === "نیم") {
    value += 0.5;
    decimals = 1;
  }
  return { value, to, unit, unitAt, decimals };
}

// ---------- things and places ----------
/** A word's thing (storyboard ObjectId) and the words a plate's «shows» must have to illustrate it. */
const OBJECTS: { re: RegExp; id: string; plate: RegExp }[] = [
  { re: /^(مینروبی|پاکسازی|مینزدایی)/, id: "sweep", plate: /sweep|escort|convoy|clear/i },
  { re: /^(نفتکش|کشتی|ناو|شناور)/, id: "tanker", plate: /tanker|ship|vlcc|vessel/i },
  { re: /^(مین|مینهای|مینها)$/, id: "mine", plate: /\bmine\b/i },
  { re: /^مینخورده/, id: "tanker", plate: /tanker|ship|vlcc/i },
  { re: /^(بشکه|نفت)$/, id: "barrel", plate: /barrel|oil/i },
  { re: /^(لوله|خطلوله)/, id: "pipeline", plate: /pipe/i },
  { re: /^(دلار|ریال|تومان|پول)/, id: "banknote", plate: /money|banknote|coin/i },
  { re: /^(توافق|قرارداد|مذاکره|معاهده)/, id: "treaty", plate: /treaty|document|table/i },
  { re: /^(پالایشگاه|کارخانه)/, id: "factory", plate: /refinery|factory/i },
  { re: /^(کانتینر|بار)$/, id: "container", plate: /container/i },
  { re: /^(اسکورت|محافظ)/, id: "shield", plate: /escort|shield/i },
  // video-1222: a blockade at sea is ships across a lane
  { re: /^(محاصره|محاصرهٔ)/, id: "tanker", plate: /blockade|tanker|ship/i },
  // a route said: its lane draws on the map (or a ship sails it on a plate of the strait)
  { re: /^(مسیر|مسیرهای|آبراه|کریدور|راهآبی)/, id: "lane", plate: /strait|lane|route|channel/i },
];
export const objectOf = (w: string) => OBJECTS.find((o) => o.re.test(norm(w)));
/** The icon drawn for a thing (storyboard/objects.tsx ids). */
export const ICON_OF: Record<string, string> = { sweep: "mine", tanker: "tanker", mine: "mine", barrel: "barrel", pipeline: "pipeline", banknote: "banknote", treaty: "treaty", factory: "factory", container: "container", shield: "shield" };
/** Who speaks or acts: the actor's state (its colour and side). */
const ACTORS: Record<string, string> = { سپاه: "IRN", ایران: "IRN", تهران: "IRN", آمریکا: "USA", امریکا: "USA", واشنگتن: "USA", پنتاگون: "USA", اسرائیل: "ISR", عربستان: "SAU", ریاض: "SAU", امارات: "ARE", چین: "CHN", روسیه: "RUS", انگلیس: "GBR", بریتانیا: "GBR" };
const DECIDE = /^(تصمیم|گزینه|انتخاب|راه)$/;
const STOP = new Set(["و", "از", "به", "با", "در", "را", "که", "این", "آن", "یک", "چه", "می", "است", "بود", "شد", "هم", "یا", "اگر", "تا", "برای", "بر", "چند", "هر", "همه", "دیگر", "امروز", "بعد", "قبل", "طول", "کشید", "میگوید", "میداند", "گفت", "نزدیک"]);

type Place = { tokens: string[]; lon: number; lat: number; a3?: string; mark?: number };
function gazetteer(b: Beat): Place[] {
  const out: Place[] = [];
  const marks: Mark[] = b.kind === "hook" ? (b.marks ?? []) : b.kind === "map" || b.kind === "demand" || b.kind === "road" ? (b.marks ?? []) : [];
  marks.forEach((m, i) => {
    if (m.kind === "label") out.push({ tokens: m.t.split(/\s+/).map(norm).filter(Boolean), lon: m.lon, lat: m.lat, mark: i });
  });
  for (const p of [...Object.values(PLACES_FA), ...Object.values(SEA_PLACES_FA)]) out.push({ tokens: p.t.split(/\s+/).map(norm).filter(Boolean), lon: p.lon, lat: p.lat });
  for (const [a3, name] of Object.entries(NAMES_FA)) {
    const ll = country(a3)?.centroid ?? CAPITALS[a3];
    if (ll) out.push({ tokens: name.split(/\s+/).map(norm).filter(Boolean), lon: ll[0], lat: ll[1], a3 });
  }
  // the longest name first («تنگهٔ هرمز» before «هرمز»)
  return out.filter((p) => p.tokens.length).sort((a, z) => z.tokens.length - a.tokens.length);
}
const lookOf = (b: Beat) => (b.kind === "hook" || b.kind === "map" || b.kind === "demand" ? b.look : b.kind === "road" ? b.look : undefined);
const near = (a: { lon: number; lat: number }, z: { lon: number; lat: number }, deg: number) => Math.hypot(a.lon - z.lon, a.lat - z.lat) <= deg;

/** The visual intents of every clause the narrator says (and of the writer's own beat.visuals). */
export function planIntents(c: ReelContent, sb: Pick<Storyboard, "words">): { clauses: Clause[]; intents: Intent[] } {
  const clauses = clausesOf(sb, c);
  const intents: Intent[] = [];
  const sides = new Map<string, number>();
  for (const cl of clauses) {
    const b = c.beats[cl.beat];
    const words = sb.words.slice(cl.from, cl.to).map((w) => w.text);
    const marks: Mark[] = b.kind === "hook" ? (b.marks ?? []) : b.kind === "map" || b.kind === "demand" || b.kind === "road" ? (b.marks ?? []) : [];
    const look = lookOf(b);
    const title = faText(b.kind === "hook" ? b.title : b.kind === "map" ? (b.caption ?? "") : "");
    // constant-set-1212: one constant set per Reel, the map table. Only the hook plays its AI plate (the table seen at eye
    // level, frame 0, and again for the loop); every later beat happens on the map, its things are marks or overlays.
    const plate = b.kind === "hook" ? (b.plate?.shows ?? "") : "";
    const add = (k: number, x: Omit<Intent, "beat" | "cue" | "clause" | "word" | "at">) => intents.push({ beat: cl.beat, cue: cl.cue, clause: cl.n, word: cl.from + k, at: sb.words[cl.from + k].at, ...x });
    const used = new Set<number>();
    // the writer's own intents first
    for (const v of (b as { visuals?: Visual[] }).visuals ?? []) {
      const k = words.findIndex((w) => norm(w) === norm(v.word));
      if (k < 0) continue;
      used.add(k);
      add(k, { kind: v.show, via: v.show === "place" ? "map" : "overlay", text: faText(v.text ?? words[k]), lon: v.lon, lat: v.lat, object: v.object });
    }
    const places = gazetteer(b);
    for (let k = 0; k < words.length; k += 1) {
      if (used.has(k)) continue;
      const w = norm(words[k]);
      if (!w) continue;
      // a number said in words (or digits)
      const num = readNumber(words, k);
      if (num && !(num.value === 1 && num.to === k + 1)) {
        const prev = norm(words[k - 1] ?? "");
        const season = SEASONS.has(prev);
        const yearV = season && num.value < 100 ? 1300 + num.value : num.value;
        const year = season || (Number.isInteger(num.value) && ((num.value >= 1300 && num.value <= 1499) || (num.value >= 1900 && num.value <= 2100)));
        const shown = year ? faText(String(yearV)) : faNumber(num.value, num.decimals);
        const unitWord = num.unitAt !== undefined ? words[num.unitAt].replace(ENDS, "") : "";
        const text = year ? `${season ? words[k - 1].replace(ENDS, "") + " " : ""}${shown}` : `${shown}${unitWord ? " " + unitWord : ""}`;
        const inTitle = title.includes(shown);
        const pileOf = num.unitAt !== undefined ? objectOf(words[num.unitAt]) : undefined;
        const via: IntentVia = b.kind === "number" ? "beat" : inTitle ? "title" : "overlay";
        const gone = words.findIndex((x, q) => q > k && /^(نابود|منهدم|خنثی|پاکسازی|جمع‌آوری|جمعآوری)/.test(norm(x)));
        const found = words.findIndex((x, q) => q > k && /^(پیدا|کشف|شناسایی|ردیابی)/.test(norm(x)));
        // constant-set-1212: a span of time said («چهار ماه و نیم طول کشید») elapses on a time bar while the clause goes on
        const timeUnit = !year && /^(ماه|سال|روز|هفته|ساعت)/.test(norm(unitWord));
        const clauseEnd = sb.words[cl.from + words.length - 1]?.end;
        add(k, { kind: "number", via, text, value: year ? yearV : num.value, decimals: year ? 0 : num.decimals, year, ...(timeUnit && clauseEnd !== undefined ? { hold: "elapse" as const, holdUntil: clauseEnd + 0.9 } : {}), ...(pileOf && !year && num.value >= 10 ? { pile: ICON_OF[pileOf.id] ?? pileOf.id, ...(gone >= 0 ? { clearAt: sb.words[cl.from + gone].at } : {}), ...(found >= 0 ? { foundAt: sb.words[cl.from + found].at } : {}), hold: "sweep-drift" as const, holdUntil: (gone >= 0 ? sb.words[cl.from + gone].at : sb.words[cl.from + words.length - 1]?.end ?? 0) + 1.2 } : {}) });
        for (let q = k; q < (num.unitAt ?? num.to - 1) + 1; q += 1) used.add(q);
        k = (num.unitAt ?? num.to - 1);
        continue;
      }
      // an actor (a side of a claim) or a place
      const actor = ACTORS[w];
      const pl = places.find((p) => p.tokens.every((t, q) => norm(words[k + q] ?? "") === t));
      const claimA3 = marks.filter((m) => m.kind === "callout" && (m as { a3?: string }).a3).map((m) => (m as { a3?: string }).a3!);
      const asActor = actor && (claimA3.includes(actor) || !pl || (look && pl && !near(pl, look, Math.max(25, look.span * 3))));
      if (asActor) {
        const side = sides.get(`${cl.beat}:${actor}`) ?? sides.size;
        sides.set(`${cl.beat}:${actor}`, side);
        const mi = marks.findIndex((m) => m.kind === "callout" && (m as { a3?: string }).a3 === actor);
        add(k, { kind: "split", via: mi >= 0 ? "mark" : "overlay", text: words[k].replace(ENDS, ""), side: [...sides.keys()].filter((x) => x.startsWith(`${cl.beat}:`)).indexOf(`${cl.beat}:${actor}`), color: actor === "IRN" ? "#ffb020" : "#3d8fe0", ...(mi >= 0 ? { mark: mi } : {}) });
        used.add(k);
        continue;
      }
      if (pl) {
        const mi = pl.mark ?? marks.findIndex((m) => (m.kind === "label" || m.kind === "pins" || m.kind === "marker") && "lon" in m && near(m as { lon: number; lat: number }, pl, 0.6));
        add(k, { kind: "place", via: "map", text: words.slice(k, k + pl.tokens.length).join(" ").replace(ENDS, ""), lon: pl.lon, lat: pl.lat, ...(mi !== undefined && mi >= 0 ? { mark: mi } : {}) });
        for (let q = k; q < k + pl.tokens.length; q += 1) used.add(q);
        k += pl.tokens.length - 1;
        continue;
      }
      const ob = objectOf(words[k]);
      if (ob) {
        const mi = marks.findIndex((m) => (m.kind === "object" && (m.id === ob.id || (ob.id === "sweep" && m.id === "mine"))) || (ob.id === "lane" && m.kind === "lane"));
        const via: IntentVia = plate && ob.plate.test(plate) ? "plate" : mi >= 0 ? "mark" : "overlay";
        // constant-set-1212: a route said is sailed: a tanker crosses it from the word to the beat's end (meaning: ships pass)
        const lastOfBeat = sb.words.filter((w) => w.cue === b.cue).pop()?.end;
        const nextBeatAt = sb.words.find((w) => c.beats.findIndex((z) => z.cue === w.cue) > cl.beat)?.at;
        const sail = ob.id === "lane" && mi >= 0 && via === "mark" && lastOfBeat !== undefined;
        add(k, { kind: "object", via, text: words[k].replace(ENDS, ""), object: ICON_OF[ob.id] ?? ob.id, ...(mi >= 0 ? { mark: mi } : {}), ...(sail ? { hold: "sail" as const, holdUntil: Math.max(lastOfBeat! + 1.0, nextBeatAt ?? 0) } : {}) });
        used.add(k);
        continue;
      }
      if (DECIDE.test(w) || (b.kind === "poll" && k === 0)) {
        add(k, { kind: "decision", via: b.kind === "poll" ? "poll" : "overlay", text: words[k].replace(ENDS, "") });
        used.add(k);
      }
    }
    // a clause with nothing named: the beat's own picture when it opens the beat, a question's card, else the beat's next
    // mark nobody has claimed yet enters on the clause's first word (a disc, a pin, a line: the map's own answer)
    if (!intents.some((x) => x.beat === cl.beat && x.clause === cl.n)) {
      const key = words.map((x) => x.replace(ENDS, "")).filter((x) => !STOP.has(norm(x)) && norm(x).length >= 3)[0];
      const keyAt = key ? Math.max(0, words.findIndex((x) => x.replace(ENDS, "") === key)) : 0;
      const free = marks.findIndex((m, i) => m.kind !== "fill" && m.kind !== "hatch" && !intents.some((x) => x.beat === cl.beat && x.mark === i));
      if (cl.n === 0 && b.kind !== "hook" && b.kind !== "map") add(0, { kind: "card", via: b.kind === "poll" ? "poll" : "beat", text: "" });
      else if (/[؟?]$/.test(words[words.length - 1] ?? "") && key) add(keyAt, { kind: "card", via: "overlay", text: key });
      else if (free >= 0 && !(b.kind === "hook" && b.plate)) add(keyAt, { kind: "object", via: "mark", text: key ?? "", mark: free });
    }
  }
  // video-1222 (constant-set shots of 2.5-4 s; Reel 210 sim: «no new picture for 3.9 s»): energy comes from motion inside
  // the shot (ahura-divan-style §5a.4). Wherever the narration runs over 2 s between two new pictures (an intent or a cut),
  // the key word nearest the middle of that stretch brings the next of: an unclaimed mark of its beat (the map's own
  // answer), the thing named, drawn as its chip. Nothing is invented: a
  // stretch with no key word and no mark stays, and the narration check refuses it.
  const shotStarts = ((sb as Partial<Storyboard>).shots ?? []).map((x) => x.start);
  // video-1222: a view that comes inside a shot (director viewAt: a road's cost, a figure's line) is that clause's picture
  for (const sh of (sb as Partial<Storyboard>).shots ?? []) {
    for (const t of sh.viewAt ?? []) {
      const j = sb.words.findIndex((w) => Math.abs(w.at - t) < 0.02);
      const cl = j >= 0 ? clauses.find((x) => j >= x.from && x.to > j) : undefined;
      if (cl && !intents.some((x) => x.word === j)) intents.push({ beat: cl.beat, cue: cl.cue, clause: cl.n, word: j, at: t, kind: "card", via: "beat", text: "" });
    }
  }
  const firstAt = sb.words[0]?.at ?? 0;
  const lastAt = sb.words[sb.words.length - 1]?.end ?? 0;
  for (let guard = 0; guard < 40; guard += 1) {
    const changes = [...intents.map((x) => x.at), ...shotStarts].sort((p, q) => p - q);
    let filled = false;
    for (let i = 1; i < changes.length && !filled; i += 1) {
      const lo = changes[i - 1];
      const hi = changes[i];
      if (hi - lo <= 2.0 || hi <= firstAt || lo >= lastAt) continue;
      const mid = (lo + hi) / 2;
      const cand = sb.words
        .map((w, j) => ({ w, j }))
        .filter(({ w }) => w.at >= lo + 0.8 && w.at <= hi - 0.6 && !STOP.has(norm(w.text.replace(ENDS, ""))) && norm(w.text.replace(ENDS, "")).length >= 3)
        .sort((p, q) => Math.abs(p.w.at - mid) - Math.abs(q.w.at - mid));
      for (const { w, j } of cand) {
        const cl = clauses.find((x) => j >= x.from && j < x.to);
        if (!cl) continue;
        const b = c.beats[cl.beat];
        if (b.kind === "hook" && b.plate) continue;
        const marks: Mark[] = b.kind === "hook" ? (b.marks ?? []) : b.kind === "map" || b.kind === "demand" || b.kind === "road" ? (b.marks ?? []) : [];
        const base = { beat: cl.beat, cue: cl.cue, clause: cl.n, word: j, at: w.at };
        const text = w.text.replace(ENDS, "");
        const free = marks.findIndex((m, mi) => m.kind !== "fill" && m.kind !== "hatch" && !intents.some((x) => x.beat === cl.beat && x.mark === mi));
        const ob = objectOf(w.text);
        if (free >= 0) intents.push({ ...base, kind: "object", via: "mark", text, mark: free });
        else if (ob && !intents.some((x) => x.beat === cl.beat && x.kind === "object" && x.via === "overlay")) intents.push({ ...base, kind: "object", via: "overlay", text, object: ICON_OF[ob.id] ?? ob.id });
        else continue;
        filled = true;
        break;
      }
    }
    if (!filled) break;
  }
  intents.sort((a, z) => a.at - z.at);
  return { clauses, intents };
}

/** Where an AI plate may play in a beat (seconds): from the word of a thing the plate shows to the next named place, number or side. */
export function plateWindows(c: ReelContent, sb: Pick<Storyboard, "words" | "shots">, intents: Intent[]): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>();
  c.beats.forEach((b, bi) => {
    if (!b.plate || b.kind !== "hook") return;
    const shots = sb.shots.filter((s) => s.beat === bi);
    if (!shots.length) return;
    const a = shots[0].start;
    const e = shots[shots.length - 1].start + shots[shots.length - 1].dur;
    // the hook: its plate is the thing of the story on frame 0, the whole hook
    if (bi === 0) return out.set(bi, [[a, e]]);
    const mine = intents.filter((x) => x.beat === bi);
    const wins: [number, number][] = [];
    for (const x of mine) {
      if (x.via !== "plate") continue;
      const next = mine.find((z) => z.at > x.at && z.via !== "plate");
      const from = Math.max(a, x.at - 0.1);
      const to = next ? next.at - 0.1 : e;
      if (to - from >= 0.9) wins.push([from, to]);
    }
    // windows that touch are one
    const merged = wins.sort((p, q) => p[0] - q[0]).reduce<[number, number][]>((acc, w) => (acc.length && w[0] <= acc[acc.length - 1][1] + 0.05 ? (acc[acc.length - 1][1] = Math.max(acc[acc.length - 1][1], w[1]), acc) : [...acc, w]), []);
    out.set(bi, merged);
  });
  return out;
}

/** Every clause has its own visual beat; no narrated stretch goes over 2 s without a new picture (intents + the director's cuts). */
/** Seconds a counted number takes to reach its value (Reel.tsx counts over the same 1.2 s). */
export const COUNT_S = 1.2;
/** Seconds a covering beat may sit finished before the next word-anchored beat without a hold-motion. */
export const HOLD_GAP = 1.0;
/** Beats that cover the art zone with their own picture (a counted pile): what stands behind them does not move the frame. */
export const covers = (x: Intent) => x.kind === "number" && Boolean(x.pile);
export function narrationProblems(c: ReelContent, sb: Storyboard, plan = planIntents(c, sb), moves: number[] = []): string[] {
  const out: string[] = [];
  // narration-1211 r4 (render 3 held 18.4-21.4 s on a finished pile): a covering beat that finishes before the next
  // word-anchored beat must carry a hold-motion
  for (const x of plan.intents) {
    if (!covers(x) || x.hold) continue;
    const done = x.at + COUNT_S;
    const next = Math.min(...plan.intents.filter((y) => y !== x && y.at > x.at).map((y) => y.at), sb.words[sb.words.length - 1]?.end ?? done);
    if (next - done > HOLD_GAP) out.push(`${x.cue} «${x.text}»: finished at ${done.toFixed(1)} s, nothing moves it until ${next.toFixed(1)} s (no hold-motion)`);
  }
  for (const cl of plan.clauses) if (!plan.intents.some((x) => x.beat === cl.beat && x.clause === cl.n)) out.push(`${cl.cue} «${cl.text}»: no visual beat for this clause`);
  // the new pictures: every intent, every camera move (a shot), and (constant-set-1212) the stretches a beat's own motion
  // fills: a hold-motion, or the hook's AI plate, whose clip moves
  const changes = [...plan.intents.map((x) => x.at), ...sb.shots.map((s) => s.start), ...sb.shots.flatMap((s) => s.lands ?? []), ...moves].sort((a, z) => a - z);
  const moving: [number, number][] = plan.intents.filter((x) => x.hold && x.holdUntil !== undefined).map((x) => [x.at, x.holdUntil!]);
  for (const [, wins] of plateWindows(c, sb, plan.intents)) for (const w of wins) moving.push(w);
  // a ship that sails, a strike that falls: the object moves through its whole shot
  for (const s of sb.shots) {
    const ms = (c.beats[s.beat] as { marks?: Mark[] }).marks ?? [];
    if (s.marks.some((i) => { const m = ms[i]; return m?.kind === "object" && (m.move === "sail" || m.move === "arc" || m.move === "drop" || m.move === "approach"); })) moving.push([s.start, s.start + s.dur]);
  }
  const covered = (a: number, z: number) => moving.some(([m0, m1]) => m0 <= a + 0.05 && m1 >= z - 0.05);
  const first = sb.words[0]?.at ?? 0;
  const last = sb.words[sb.words.length - 1]?.end ?? 0;
  // video-1222: the stretch measured is the NARRATED part of the gap (the narrator's lines, sb.voice): with 2.5-4 s shots a
  // beat's silent reading time after its line (a poll read after «کدام؟», a figure after its sentence) used to count as
  // narration; a picture that holds while nobody speaks is the held-picture gate's (qa.mjs static-check), not this one
  const spans = sb.voice.map((v) => [v.from / sb.fps, (v.from + v.frames) / sb.fps] as [number, number]);
  const said = (a: number, z: number) => spans.reduce((n, [v0, v1]) => n + Math.max(0, Math.min(z, v1) - Math.max(a, v0)), 0);
  for (let i = 1; i < changes.length; i += 1) {
    const gap = changes[i] - changes[i - 1];
    const heard = spans.length ? said(changes[i - 1], changes[i]) : gap;
    if (changes[i] > first && changes[i - 1] < last && heard > 2.05 && !covered(changes[i - 1], changes[i])) out.push(`no new picture for ${gap.toFixed(1)} s from ${changes[i - 1].toFixed(1)} s (${heard.toFixed(1)} s of it narrated)`);
  }
  return out;
}

// ---------- subtitles ----------
/** Letters one subtitle line holds at 54 px in the 940 px band (Vazirmatn bold, ~0.55 em a letter, spaces included). */
export const SUB_CHARS = 32;
export const SUB_LEAD = 0.05;
/** Words a phrase line may break before (it never ends on them). */
const BREAK_BEFORE = new Set(["و", "که", "از", "به", "با", "در", "تا", "برای", "نزدیک", "بعد", "اما", "ولی", "یا", "را"].map(norm));
export type SubPage = { cue: string; from: number; to: number; lines: { words: { j: number; text: string; at: number; end: number }[] }[] };
const len = (ws: { text: string }[]) => ws.map((w) => w.text).join(" ").length;
/** Splits words into lines of at most SUB_CHARS at the best phrase boundary (after punctuation, before a joining word). */
function phraseLines(ws: { j: number; text: string; at: number; end: number }[]): { j: number; text: string; at: number; end: number }[][] {
  if (len(ws) <= SUB_CHARS || ws.length < 2) return [ws];
  let best = -1;
  let bestScore = -Infinity;
  for (let k = 1; k < ws.length; k += 1) {
    const a = ws.slice(0, k);
    const z = ws.slice(k);
    if (len(a) > SUB_CHARS) break;
    const punct = ENDS.test(a[a.length - 1].text) ? 6 : 0;
    const before = BREAK_BEFORE.has(norm(z[0].text)) ? 3 : 0;
    const tail = BREAK_BEFORE.has(norm(a[a.length - 1].text)) ? -8 : 0;
    // ezafe ties: never break after a word with «ٔ» or between a number's words («هزار و دویست»)
    // a number stays with its unit («چهار ماه») and its own words («هزار و دویست»)
    const ezafe = /ٔ$/.test(a[a.length - 1].text) || (numWord(a[a.length - 1].text) !== null && !ENDS.test(a[a.length - 1].text)) || (norm(z[0].text) === "و" && numWord(a[a.length - 1].text) !== null) ? -10 : 0;
    const half = norm(z[0].text) === "و" && norm(z[1]?.text ?? "") === "نیم" ? -10 : 0;
    // fewest lines first: a cut that leaves the rest too long for one line costs a whole line
    const rest = len(z) > SUB_CHARS ? -9 : 0;
    const balance = -Math.abs(len(a) - len(z)) / 6 + half + rest;
    const lone = z.length === 1 || a.length === 1 ? -4 : 0;
    const s = punct + before + tail + ezafe + balance + lone;
    if (s > bestScore) {
      bestScore = s;
      best = k;
    }
  }
  if (best < 0) best = 1;
  return [ws.slice(0, best), ...phraseLines(ws.slice(best))];
}
/** The whole narration as pages of one or two phrase lines: a clause per page, cut at phrase boundaries, every word in order. */
export function subtitlePages(sb: Pick<Storyboard, "words">, c?: ReelContent): SubPage[] {
  const pages: SubPage[] = [];
  const clauses = c ? clausesOf(sb, c) : null;
  const groups: number[][] = [];
  if (clauses && clauses.length) {
    for (const cl of clauses) groups.push(Array.from({ length: cl.to - cl.from }, (_, q) => cl.from + q));
  } else {
    let cur: number[] = [];
    sb.words.forEach((w, j) => {
      if (cur.length && sb.words[cur[0]].cue !== w.cue) {
        groups.push(cur);
        cur = [];
      }
      cur.push(j);
      if (ENDS.test(w.text)) {
        groups.push(cur);
        cur = [];
      }
    });
    if (cur.length) groups.push(cur);
  }
  for (const g of groups) {
    const ws = g.map((j) => ({ j, text: sb.words[j].text, at: sb.words[j].at, end: sb.words[j].end }));
    const lines = phraseLines(ws);
    // two lines to a page
    for (let q = 0; q < lines.length; q += 2) {
      const ls = lines.slice(q, q + 2);
      const all = ls.flat();
      pages.push({ cue: sb.words[g[0]].cue, from: all[0].at - 0.12, to: all[all.length - 1].end + 0.35, lines: ls.map((words) => ({ words })) });
    }
  }
  // a page stays until the next one starts (no blink in a short pause), never past it
  for (let i = 0; i < pages.length; i += 1) {
    const next = pages[i + 1];
    if (next) pages[i].to = next.from - pages[i].to < 0.6 ? next.from : Math.min(pages[i].to, next.from);
  }
  return pages;
}
export const pageAt = (pages: SubPage[], t: number) => pages.find((p) => t >= p.from && t < p.to) ?? null;

/** The subtitles are the script: 100 % of the said words, in order, each lit within 80 ms of its word; no Latin digit. */
export function subtitleProblems(c: ReelContent, sb: Storyboard, pages = subtitlePages(sb, c)): string[] {
  const out: string[] = [];
  const shown = pages.flatMap((p) => p.lines.flatMap((l) => l.words));
  const covered = new Set(shown.map((w) => w.j));
  const missing = sb.words.map((w, j) => (covered.has(j) ? null : w.text)).filter(Boolean);
  if (missing.length) out.push(`${missing.length} said word(s) never shown: ${missing.slice(0, 6).join(" ")}`);
  if (shown.some((w, i) => i > 0 && w.j <= shown[i - 1].j)) out.push("subtitle words out of order");
  // the page is on screen when its word is lit
  for (const w of shown) {
    const lit = w.at - SUB_LEAD;
    const p = pages.find((x) => x.lines.some((l) => l.words.some((z) => z.j === w.j)))!;
    if (lit < p.from - 1e-6 || lit >= p.to) out.push(`«${w.text}» lit outside its page`);
    const drift = Math.abs(lit - sb.words[w.j].at);
    if (drift > 0.08) out.push(`«${w.text}» drifts ${Math.round(drift * 1000)} ms`);
  }
  // every narrated beat's subtitle words are its script's words (harakat and ZWNJ aside)
  for (const b of c.beats) {
    if (!b.say) continue;
    // a road's letter is the letter, said by its name or written (video-1222)
    const letter = (t: string) => (t === norm("جیم") ? norm("ج") : t);
    const said = shown.filter((w) => sb.words[w.j].cue === b.cue).map((w) => letter(norm(w.text))).filter(Boolean).join(" ");
    const want = b.say.split(/\s+/).map((t) => letter(norm(t))).filter(Boolean).join(" ");
    if (said && /[0-9۰-۹]/.test(b.say) === false && said !== want) out.push(`${b.cue}: «${said}» ≠ script «${want}»`);
  }
  for (const p of pages) for (const l of p.lines) {
    const s = l.words.map((w) => w.text).join(" ");
    if (hasLatinDigit(s)) out.push(`Latin digits in «${s}»`);
    if (s.length > SUB_CHARS + 6) out.push(`line too long (${s.length}): «${s}»`);
  }
  return out;
}

// ---------- constant set (Ali on revived-v3, 12 Dec 2026: «transition kheili sari mishan, bazan rabti nadaran, constant
// hefz beshe, enghad ja b ja nashe») ----------
// One constant base set per Reel, the map table: every beat happens on or over it. The hook's AI plate is the same table
// at eye level; the camera pushes through it into the map at the hook's end and pulls back into it for the close (the one
// excursion, both moves, Reel.tsx PUSH_THROUGH). Shots last 2.5-4 s; the 1.5-2 s beat comes from motion inside the shot.

/** Seconds a shot must last (director MIN_SHOT = 75 frames). */
export const SHOT_MIN_S = 2.5;
/** At most one hard cut in any window of this many seconds. */
export const CUT_WINDOW_S = 6;
/** Which look a beat is seen in: the hook's (and the close's) AI plate of the table, or the table itself. */
export const setOf = (c: ReelContent, bi: number): "plate" | "table" => {
  const b = c.beats[bi];
  const hookPlate = c.beats[0]?.kind === "hook" && Boolean(c.beats[0].plate);
  return (bi === 0 && hookPlate) || (b?.kind === "poll" && hookPlate) ? "plate" : "table";
};

/** Shot rules: shots of 2.5 s or more, at most one hard cut per 6 s, the set left once at most (and only by a move). */
export function shotProblems(c: ReelContent, sb: Pick<Storyboard, "shots" | "fps">): string[] {
  const out: string[] = [];
  const shots = sb.shots;
  shots.forEach((s, i) => {
    if (s.dur < SHOT_MIN_S - 1 / sb.fps) out.push(`shot ${i + 1} (${c.beats[s.beat]?.cue}) lasts ${s.dur.toFixed(2)} s, under ${SHOT_MIN_S} s`);
  });
  // a cut is a change of look between two shots; the hook->table and table->close changes are push-throughs (moves)
  const cuts: number[] = [];
  let entries = 0;
  for (let i = 1; i < shots.length; i += 1) {
    const a = setOf(c, shots[i - 1].beat), z = setOf(c, shots[i].beat);
    if (a === z) continue;
    const pushThrough = (shots[i - 1].beat === 0 && a === "plate") || (c.beats[shots[i].beat]?.kind === "poll" && z === "plate");
    if (z === "plate") entries += 1;
    if (!pushThrough) cuts.push(shots[i].start);
  }
  if (entries > 1) out.push(`the Reel leaves the map table ${entries} times (once at most, and back by a camera move)`);
  for (let i = 0; i < cuts.length; i += 1) {
    const inWin = cuts.filter((t) => t >= cuts[i] && t < cuts[i] + CUT_WINDOW_S).length;
    if (inWin > 1) { out.push(`${inWin} hard cuts within ${CUT_WINDOW_S} s from ${cuts[i].toFixed(1)} s`); break; }
  }
  return out;
}

/** What a beat is about: its things (a sweep is about mines), its places, its numbers; a beat with no place of its own
 *  stands on the last place («آن منطقه»), as the director keeps the camera there. */
export function anchorsOf(c: ReelContent, sb: Pick<Storyboard, "words">, plan = planIntents(c, sb)): Set<string>[] {
  const out: Set<string>[] = [];
  let lastPlaces: string[] = [];
  c.beats.forEach((b, bi) => {
    const a = new Set<string>();
    const words = sb.words.filter((w) => w.cue === b.cue).map((w) => w.text);
    const said = words.length ? words : String(b.say ?? "").split(/\s+/);
    for (const w of said) {
      const ob = objectOf(w);
      if (ob) a.add(`thing:${ob.id === "sweep" ? "mine" : ob.id}`);
      if (/مین/.test(norm(w))) a.add("thing:mine");
    }
    for (const m of b.kind === "map" || b.kind === "hook" ? ((b.marks as Mark[] | undefined) ?? []) : []) {
      if (m.kind === "object") a.add(`thing:${String(m.id) === "sweep" ? "mine" : m.id}`);
      if (m.kind === "lane") a.add("thing:lane");
    }
    const places: string[] = [];
    for (const x of plan.intents.filter((y) => y.beat === bi)) {
      if (x.kind === "place") places.push(`place:${norm(x.text)}`);
      if (x.kind === "number" && !x.year && x.value !== undefined) a.add(`number:${x.value}`);
      if (x.kind === "object" && x.object) a.add(`thing:${x.object === "sweep" ? "mine" : x.object}`);
    }
    // only a beat with no view of its own stands on the last place (the director keeps the camera there)
    const ownLook = Boolean((b as { look?: unknown }).look);
    for (const p of places.length ? places : ownLook ? [] : lastPlaces) a.add(p);
    if (places.length) lastPlaces = places;
    else if (ownLook) lastPlaces = [];
    out.push(a);
  });
  return out;
}

/** Where a beat stands on the table: its view (or the last one, for a beat with no place of its own) and its points. */
function regionsOf(c: ReelContent, plan: { intents: Intent[] }): { look: { lon: number; lat: number; span: number } | null; pts: [number, number][] }[] {
  let last: { lon: number; lat: number; span: number } | null = null;
  return c.beats.map((b, bi) => {
    const own = (b as { look?: { lon: number; lat: number; span: number } }).look ?? null;
    const look = own ?? last;
    if (own) last = own;
    const pts: [number, number][] = plan.intents.filter((x) => x.beat === bi && x.kind === "place" && x.lon !== undefined).map((x) => [x.lon!, x.lat!]);
    for (const m of ((b as { marks?: Mark[] }).marks ?? [])) if ("lon" in m && typeof m.lon === "number" && typeof (m as { lat?: number }).lat === "number") pts.push([m.lon, (m as { lat: number }).lat]);
    if (look) pts.push([look.lon, look.lat]);
    return { look, pts };
  });
}
const inView = (v: { lon: number; lat: number; span: number } | null, p: [number, number]) => Boolean(v) && Math.abs(p[0] - v!.lon) <= v!.span * 0.6 && Math.abs(p[1] - v!.lat) <= v!.span * 0.6;

/** Every beat shares an anchor (a thing, a place or a number) with the one before it, or stands within the view the one
 *  before had of the table (a push or a pan reaches it); otherwise the plan is refused. */
export function relatedProblems(c: ReelContent, sb: Pick<Storyboard, "words">, plan = planIntents(c, sb)): string[] {
  const an = anchorsOf(c, sb, plan);
  const rg = regionsOf(c, plan);
  const out: string[] = [];
  for (let i = 1; i < c.beats.length; i += 1) {
    const shared = [...an[i]].filter((x) => an[i - 1].has(x));
    const near = rg[i].pts.some((p) => inView(rg[i - 1].look, p)) || rg[i - 1].pts.some((p) => inView(rg[i].look, p));
    if (!shared.length && !near) out.push(`${c.beats[i - 1].cue} → ${c.beats[i].cue}: nothing in common (${[...an[i - 1]].join(", ") || "—"} | ${[...an[i]].join(", ") || "—"})`);
  }
  return out;
}

/**
 * constant-set-1212 r4 (the r3 sample still held 8.8–10.9 s and 26.7–28.8 s: 2.1 s between two lit events, the limit
 * is 2 s): the narrated events that light the map table (Reel.tsx EventGlow). Every visual beat said on the table, and
 * where two of them (or the last one and the beat's end) stand more than ECHO_GAP_S apart, the narrator's own words in
 * between light the same thing again: «بریجتون» lights the tanker «نفت‌کش» lit, «بی‌مین» the routes «مسیرهای» lit.
 */
export const ECHO_GAP_S = 1.6;
export function glowEvents(c: ReelContent, sb: Storyboard, intents: Intent[] = sb.intents ?? []): Intent[] {
  const base = intents.filter((x) => x.via !== "plate" && x.via !== "poll" && x.kind !== "decision");
  const out: Intent[] = [...base];
  const used = new Set(base.map((x) => x.word));
  for (const bi of new Set(base.map((x) => x.beat))) {
    const kind = c.beats[bi]?.kind;
    const shots = sb.shots.filter((s) => s.beat === bi);
    if (!shots.length || kind === "hook" || kind === "poll") continue;
    const end = shots[shots.length - 1].start + shots[shots.length - 1].dur;
    const ev = base.filter((x) => x.beat === bi).sort((a, z) => a.at - z.at);
    ev.forEach((x, i) => {
      const next = i + 1 < ev.length ? ev[i + 1].at : end;
      const gap = next - x.at;
      if (gap <= ECHO_GAP_S) return;
      const n = Math.ceil(gap / ECHO_GAP_S) - 1;
      for (let k = 1; k <= n; k++) {
        const target = x.at + (gap * k) / (n + 1);
        let best = -1, bd = Infinity;
        sb.words.forEach((w, wi) => {
          if (used.has(wi) || w.at <= x.at + 0.5 || w.at >= next - 0.3 || norm(w.text).length < 3) return;
          const d = Math.abs(w.at - target);
          if (d < bd) { bd = d; best = wi; }
        });
        if (best >= 0 && bd <= 0.8) { used.add(best); out.push({ ...x, word: best, at: sb.words[best].at }); }
      }
    });
  }
  return out.sort((a, z) => a.at - z.at);
}

/**
 * constant-set-1212 r5 (the coordinator, 13 Dec: «a mine burst on «خورد»»): where a beat with a mine (or a hit) on the
 * table says the strike («خورد», «منفجر», «اصابت»), the mine bursts there on that word. One event per strike word.
 */
export function burstEvents(c: ReelContent, sb: Storyboard): { at: number; beat: number; lon: number; lat: number }[] {
  const out: { at: number; beat: number; lon: number; lat: number }[] = [];
  c.beats.forEach((b, bi) => {
    const marks = ((b as { marks?: Mark[] }).marks ?? []) as Mark[];
    const mine = marks.find((m) => m.kind === "object" && /mine|blast/.test(String((m as { id?: string }).id))) as { lon: number; lat: number } | undefined;
    if (!mine) return;
    const shots = sb.shots.filter((s) => s.beat === bi);
    if (!shots.length) return;
    const from = shots[0].start, to = shots[shots.length - 1].start + shots[shots.length - 1].dur;
    for (const w of sb.words) if (w.at >= from && w.at < to && /^(خورد|منفجر|اصابت)/.test(norm(w.text))) out.push({ at: w.at, beat: bi, lon: mine.lon, lat: mine.lat });
  });
  return out;
}
