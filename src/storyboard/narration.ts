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
  hold?: "sweep-drift";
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
    const plate = b.plate?.shows ?? "";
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
        add(k, { kind: "number", via, text, value: year ? yearV : num.value, decimals: year ? 0 : num.decimals, year, ...(pileOf && !year && num.value >= 10 ? { pile: ICON_OF[pileOf.id] ?? pileOf.id, ...(gone >= 0 ? { clearAt: sb.words[cl.from + gone].at } : {}), ...(found >= 0 ? { foundAt: sb.words[cl.from + found].at } : {}), hold: "sweep-drift" as const } : {}) });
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
        add(k, { kind: "object", via, text: words[k].replace(ENDS, ""), object: ICON_OF[ob.id] ?? ob.id, ...(mi >= 0 ? { mark: mi } : {}) });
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
      else if (free >= 0 && !b.plate) add(keyAt, { kind: "object", via: "mark", text: key ?? "", mark: free });
    }
  }
  intents.sort((a, z) => a.at - z.at);
  return { clauses, intents };
}

/** Where an AI plate may play in a beat (seconds): from the word of a thing the plate shows to the next named place, number or side. */
export function plateWindows(c: ReelContent, sb: Pick<Storyboard, "words" | "shots">, intents: Intent[]): Map<number, [number, number][]> {
  const out = new Map<number, [number, number][]>();
  c.beats.forEach((b, bi) => {
    if (!b.plate) return;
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
export function narrationProblems(c: ReelContent, sb: Storyboard, plan = planIntents(c, sb)): string[] {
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
  // the new pictures: every intent, every cut
  const changes = [...plan.intents.map((x) => x.at), ...sb.shots.map((s) => s.start)].sort((a, z) => a - z);
  const first = sb.words[0]?.at ?? 0;
  const last = sb.words[sb.words.length - 1]?.end ?? 0;
  for (let i = 1; i < changes.length; i += 1) {
    const gap = changes[i] - changes[i - 1];
    if (changes[i] > first && changes[i - 1] < last && gap > 2.05) out.push(`no new picture for ${gap.toFixed(1)} s from ${changes[i - 1].toFixed(1)} s`);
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
    const said = shown.filter((w) => sb.words[w.j].cue === b.cue).map((w) => norm(w.text)).filter(Boolean).join(" ");
    const want = b.say.split(/\s+/).map(norm).filter(Boolean).join(" ");
    if (said && /[0-9۰-۹]/.test(b.say) === false && said !== want) out.push(`${b.cue}: «${said}» ≠ script «${want}»`);
  }
  for (const p of pages) for (const l of p.lines) {
    const s = l.words.map((w) => w.text).join(" ");
    if (hasLatinDigit(s)) out.push(`Latin digits in «${s}»`);
    if (s.length > SUB_CHARS + 6) out.push(`line too long (${s.length}): «${s}»`);
  }
  return out;
}
