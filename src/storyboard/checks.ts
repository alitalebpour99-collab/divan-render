// The storyboard's own checks (storyboard-fa.md §1 step 6, §2 «قانون‌های هر نما»), made before anything is drawn.
// Pure: the site runs them on a draft, the renderer again on what it will draw. The file itself is measured after
// the render (video/qa.mjs): frozen picture, sync, legibility, loop, loudness, darkness, the vision score.
import { TEMPLATES, recipeProblems } from "./templates";
import type { ReelContent, Storyboard } from "./types";
import { LOOP, readFrames, scriptTokens, wordsIn } from "./director";
import { actProblems, actsOf, isGeographic } from "./acts";
import { textIssues } from "./textcheck";
import { faText, hasLatinDigit, narrationProblems, planIntents, relatedProblems, setOf, shotProblems, subtitlePages, subtitleProblems } from "./narration";

/** How long a Reel may run (owner, 21 Nov 2026): as long as its content needs to be read and understood, within these. */
// owner, 3 Dec 2026: a Reel runs 30 to 40 s (the director holds a short one's question until 30 s)
export const LENGTH = { reels: [30, 40.05], youtube: [15, 600] } as const;

export type Check = { id: string; ok: boolean; detail: string; fa: string };

// ---------- the length, told to the writer and checked with a way back (review of #36, 4 Dec 2026) ----------
// The 30–40 s rule used to live only here: the writers (lib/agents/maps.ts, decision.ts) were never told it, and a
// draft over 40 s was dropped with a one-line reason nobody read. Now the writers get the target in their prompt
// (lengthBrief), a draft is measured before it is kept (draftSeconds), and a long one goes back to its writer once
// with the measured overshoot (lengthRetry); only a second miss is refused, in plain words (lengthProblem).

/** How fast the narrator reads, in letters a second (spaces included), measured on the real voice: Sara, eleven_v4,
 *  Divan's settings, 4 Dec 2026, 431 letters in 43.7 s. (director.ts guessWords assumes 13, a third too fast: the
 *  PR's own desk sample, 413 letters, measured 37 s on guessed words and would run over 40 s once voiced.) */
/** Until 1 Jan 2027 the narrator is Gemini TTS (lib/social/voice-gemini.ts, owner 19 Dec 2026). Its first take read
 *  8.5 (Erinome, 267 letters in 31.4 s) and the writers were held to that; the owner found it slow («Divan's speaking
 *  speed is low»), so the take is now brought to Sara's pace in code (voice-gemini.ts paced: 10.5 over the whole take,
 *  19 Dec v2 sample 10.5) and the writers have Sara's 10 again. */
export const LETTERS_PER_SECOND = 10;
/** What a Reel spends besides its words (leads, pads, the poll's reading time): 5 to 6.5 s on the storyboard samples
 *  that are not held to 30 s (divan-abqaiq, -desk, -table3), 12.5 s on the card-layout divan-today; the brief uses 6. */
const SILENT_SECONDS = 6;

/** The narrated letters that fill a Reel's seconds: what the writer is asked for, and (most) what the site's voice
 *  keeps (lib/social/voice.ts DECISION_NARRATION_MAX; at 270 it dropped every line past ~27 s, so a 30–40 s script
 *  lost its last roads and the poll was held silent to reach 30 s). */
export function narrationLetters(platform: keyof typeof LENGTH = "reels"): { least: number; most: number } {
  const [lo, hi] = LENGTH[platform];
  return { least: Math.round((lo - SILENT_SECONDS) * LETTERS_PER_SECOND), most: Math.round((Math.floor(hi) - SILENT_SECONDS) * LETTERS_PER_SECOND) };
}

/** The words for the writer's prompt: the time the Reel has, and the letters that fill it. */
export function lengthBrief(platform: keyof typeof LENGTH = "reels"): string {
  const [lo, hi] = LENGTH[platform];
  const { least, most } = narrationLetters(platform);
  return `LENGTH (owner, 3 Dec 2026): the finished Reel runs ${lo} to ${Math.floor(hi)} seconds in all: the hook, every narrated line, the reading pauses and the poll. The narrator reads about ${LETTERS_PER_SECOND} letters a second and about ${SILENT_SECONDS} s go to pauses and the poll, so all the narrated lines together (every say_ field) come to about ${least} to ${most} letters, spaces included, numbers counted as they are said in words; never more than ${most} (the narrator stops there). A shorter script is not padded with words: its question simply stays on screen until ${lo} s. A longer one is measured and sent back to you to cut. Cut a whole clause rather than squeezing words.`;
}

/** The note that sends a long draft back to its writer, with what to cut. */
export function lengthRetry(seconds: number, platform: keyof typeof LENGTH = "reels"): string {
  const [, hi] = LENGTH[platform];
  const over = Math.max(1, Math.ceil(seconds - Math.floor(hi)));
  return `YOUR LAST DRAFT RAN ABOUT ${seconds.toFixed(1)} s; the Reel must end by ${Math.floor(hi)} s. Write it again with the same facts and sources, about ${over} s shorter: cut about ${Math.round(over * LETTERS_PER_SECOND)} letters from the narrated lines (drop a clause or a whole line that the screen already shows), keep every number exact.`;
}

/** The owner's words for a Reel over its length (lengthProblem fa): the site (lib/social/run.ts) knows the refusal by them. */
export const TOO_LONG = /ثانیه شد و بیش از [۰-۹0-9]+ ثانیه است/;

/** Why a length is refused, for the owner (fa) and the log (detail); null when it fits. */
export function lengthProblem(seconds: number, platform: keyof typeof LENGTH = "reels"): { detail: string; fa: string } | null {
  const [lo, hi] = LENGTH[platform];
  if (seconds >= lo && seconds <= hi) return null;
  const fa = (n: number) => n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
  return seconds > hi
    ? { detail: `${seconds.toFixed(1)} s, over the ${Math.floor(hi)} s limit for ${platform}: the script must lose about ${Math.ceil(seconds - Math.floor(hi))} s`, fa: `ویدیو ${fa(seconds)} ثانیه شد و بیش از ${fa(Math.floor(hi))} ثانیه است؛ متن راوی باید حدود ${fa(Math.ceil(seconds - Math.floor(hi)))} ثانیه کوتاه‌تر نوشته شود` }
    : { detail: `${seconds.toFixed(1)} s, under the ${lo} s minimum for ${platform}`, fa: `ویدیو ${fa(seconds)} ثانیه شد و کمتر از ${fa(lo)} ثانیه است` };
}

const DOT = /[؀-ۿ]\s*[·|]|[·|]\s*[؀-ۿ]/;
const LATIN = /[A-Za-z]{2,}/;

export function storyboardChecks(c: ReelContent, sb: Storyboard): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, detail: string, fa: string) => out.push({ id, ok, detail, fa });
  const t = TEMPLATES[c.template];
  const secs = sb.total / sb.fps;
  // the length follows the content (reading time per beat, director.ts); the template's seconds are its usual length, not a limit
  const lp = lengthProblem(secs, c.platform ?? "reels");
  add("length", !lp, `${lp ? lp.detail : `${secs.toFixed(1)} s`} (${t.id} usually ${t.seconds[0]}–${t.seconds[1]})`, lp?.fa ?? "طول ویدیو از حد مجاز بیرون است");
  // the text rules: no filler, clean Persian, no line that contradicts the map (textcheck.ts)
  const issues = textIssues(c);
  add("text", !issues.length, issues.length ? issues.map((x) => `beat ${x.beat} ${x.field}: ${x.detail}`).join("; ") : "no filler, clean spelling, every named place where its mark is", "متن ویدیو مشکل دارد (پرکننده، املا یا ناهمخوانی با نقشه)");
  const recipe = recipeProblems(c);
  add("recipe", !recipe.length, recipe.length ? recipe.join("; ") : `beats follow «${t.fa}»`, "ترتیب بخش‌ها با قالب نمی‌خواند");
  // constant-set-1212: a shot lasts 2.5-4 s (was 1-2 s); the poll's last shot carries the loop's frames as well
  // (target 3-4 s; a beat of 4-5 s cannot be cut into two shots of 2.5 s, so it is one shot of up to 5 s)
  const bad = sb.shots.filter((s, i) => s.dur < 2.49 || (s.dur > 5.01 && !(i === sb.shots.length - 1 && s.dur <= 5.01 + LOOP / sb.fps)));
  add("shot-length", !bad.length, bad.length ? `shots out of 2.5–5 s: ${bad.map((s) => `#${s.n} ${s.dur.toFixed(2)} s`).join(", ")}` : `${sb.shots.length} shots, each 2.5 to 5 s`, "نمایی کوتاه‌تر از ۲٫۵ یا بلندتر از ۵ ثانیه است");
  const wordy = sb.shots.filter((s) => wordsIn(s.text.header) + wordsIn(s.text.sub) > sb.checks.max_words_per_shot);
  add("shot-words", !wordy.length, wordy.length ? `over ${sb.checks.max_words_per_shot} words: ${wordy.map((s) => `#${s.n}`).join(", ")}` : "8 words or fewer in every shot", "متن یک نما بیش از ۸ کلمه است");
  const crowded = sb.shots.filter((s) => wordsIn(s.text.header) + wordsIn(s.text.sub) + s.text.chips.reduce((n, x) => n + wordsIn(x), 0) > sb.checks.max_words_on_screen);
  add("screen-words", !crowded.length, crowded.length ? `over 12 words on screen: ${crowded.map((s) => `#${s.n}`).join(", ")}` : "12 words or fewer on screen", "روی صفحه بیش از ۱۲ کلمه است");
  const hook = c.beats[0];
  const hw = hook && hook.kind === "hook" ? wordsIn(hook.title) : 99;
  add("hook-words", hw >= 2 && hw <= 7, `hook of ${hw} words`, "قلاب بیش از ۷ کلمه است");
  // the hook is one picture: it says its line and gives way within 3 s (the reference turns its first picture in 2)
  const hookEnd = sb.shots.filter((s) => s.beat === 0 && s.text.header).reduce((t, s) => Math.max(t, s.start + s.dur), 0);
  add("hook-short", hookEnd <= 3.0, `the hook lasts ${hookEnd.toFixed(1)} s`, "قلاب بیش از ۳ ثانیه طول می‌کشد");
  // constant-set-1212: a later shot of the hook is a push on the same AI clip (no new picture), so it needs no word of its own
  const pushOnPlate = (s: (typeof sb.shots)[number]) => s.beat === 0 && setOf(c, 0) === "plate" && sb.shots.find((z) => z.beat === 0) !== s;
  const off = sb.shots.filter((s) => s.word_at !== null && Math.abs(s.word_at - s.start) > sb.checks.sync_tolerance_s + 0.2 && !pushOnPlate(s));
  add("sync", !off.length, off.length ? `shots far from their word: ${off.map((s) => `#${s.n} ${(s.word_at! - s.start).toFixed(2)} s`).join(", ")}` : "every shot starts on its word (±0.4 s)", "تصویر با کلمهٔ راوی هم‌زمان نیست");
  const v0 = sb.voice[0];
  add("voice-zero", !sb.voice.length || v0.from <= 3, v0 ? `first line at frame ${v0.from}` : "no narrator", "صدای راوی از ثانیهٔ صفر شروع نمی‌شود");
  const lastWord = sb.words.length ? sb.words[sb.words.length - 1].end : 0;
  // the last beat (the poll) may stay to be read after the narrator's last word (reading time, director.ts)
  const lastRead = c.beats.length ? readFrames(c.beats[c.beats.length - 1], sb.fps) / sb.fps : 0;
  // a Reel held to its 30 s minimum (director.ts) keeps its question on screen after the last word: that is not an empty end
  add("end", !sb.words.length || secs - lastWord <= sb.checks.end_after_last_word_s + 1.2 + lastRead || secs <= LENGTH.reels[0] + 0.05, `${(secs - lastWord).toFixed(1)} s after the last word`, "پایان ویدیو بعد از آخرین کلمه طولانی است");
  const meaningless = sb.shots.filter((s) => !s.meaning || !s.picture.asset);
  add("meaning", !meaningless.length, meaningless.length ? `shots without a meaning: ${meaningless.map((s) => `#${s.n}`).join(", ")}` : "every shot has a picture and a reason", "نمایی بی‌معنی یا بی‌تصویر است");
  // two effects a second at most
  const sfx = sb.shots.filter((s) => s.sound.sfx).map((s) => s.start);
  const dense = sfx.some((a, i) => sfx.filter((b) => b >= a && b < a + 1).length > 2 && i >= 0);
  add("sfx", !dense, `${sfx.length} effects`, "بیش از دو افکت در یک ثانیه است");
  const texts = [c.kicker, ...c.beats.flatMap((b) => (b.kind === "road" ? [b.road.title, b.road.cost] : b.kind === "hook" ? [b.title, b.sub ?? ""] : b.kind === "number" ? [b.big, b.unit, b.text] : b.kind === "demand" ? [b.wants] : b.kind === "poll" ? [b.q, ...b.options.map((o) => o.title)] : b.kind === "map" ? [b.caption ?? "", ...b.marks.flatMap((m) => (m.kind === "callout" ? [m.bold, m.sub ?? ""] : []))] : []))];
  add("no-dot", !texts.some((s) => DOT.test(s)), "no «·» or «|» beside Persian", "کنار متن فارسی «·» یا «|» آمده است");
  add("persian", !texts.some((s) => LATIN.test(s)), "no Latin words on screen (a source may name an outlet as it names itself)", "روی صفحه واژهٔ لاتین آمده است");
  // every road and every figure carries its source; every map beat with a callout too
  const unsourced = c.beats.filter((b) => (b.kind === "road" && !b.road.source) || (b.kind === "number" && !b.source) || (b.kind === "demand" && !b.source) || (b.kind === "chart" && !b.chart.source) || (b.kind === "map" && b.marks.some((m) => m.kind === "callout" || m.kind === "pins") && !b.source));
  add("sources", !unsourced.length, unsourced.length ? `beats without a source: ${unsourced.map((b) => b.cue).join(", ")}` : "every figure, road and mark has its source", "یک عدد، راه یا نشانه منبع ندارد");
  // the map rules: contested ground hatched, colours by actor or by road, never both
  // the desk's objects act on their words (acts.ts): ±0.3 s, a sound each, never still for 1.5 s
  const acts = actsOf(c, sb);
  const ap = actProblems(c, sb, acts);
  add("acts", !ap.length, ap.length ? ap.join("; ") : `${acts.length} acts, each on its word (±0.3 s) with its sound`, "آبجکتی روی کلمهٔ راوی حرکت نمی‌کند یا بی‌صداست یا بیش از ۱٫۵ ثانیه ثابت است");
  // upgrade-1204 (audit 4 Dec: «راه پ» shipped once): the caption is the script. Every narrated beat's caption words, as
  // drawn (harakat dropped), are the beat's own say-text words in the same order; a line with digits is said in words
  // by the site (speakable) and is compared only when the say-text has none
  const capOff = c.beats
    .map((b) => {
      const said = sb.words.filter((w) => w.cue === b.cue).map((w) => scriptTokens(w.text).join(" ")).filter(Boolean).join(" ");
      if (!said || !b.say || /[0-9۰-۹]/.test(b.say)) return null;
      const want = scriptTokens(b.say).join(" ");
      return said === want ? null : `${b.cue}: «${said}» ≠ «${want}»`;
    })
    .filter(Boolean);
  add("captions", !capOff.length, capOff.length ? capOff.join("; ") : "every caption word is the script's word", "زیرنویس با متن راوی یکی نیست");
  // upgrade-1204: an AI plate is labelled (the chip is drawn on its frames) and never carries the map, a count or a figure
  const plates = c.beats.filter((b) => b.plate);
  const plateBad = plates.filter((b) => !b.plate!.src || !b.plate!.shows || b.kind === "chart" || b.kind === "gauge");
  add("plates", !plateBad.length, plates.length ? `${plates.length} AI plate(s), each with the AI chip; ${plateBad.length} misplaced` : "no AI plate", "ویدیوی هوش مصنوعی جای درستی ندارد");
  add("stage", true, isGeographic(c) ? "map: the topic is a place" : "desk: the topic is not a place, no map", "صحنه");
  // narration-1211 (Ali, 11 Dec 2026: «ویدیوی دیوان انگار همه‌اش یک ویدیو است و ربط خاصی به حرف راوی ندارد»): every clause
  // the narrator says has its own visual beat on its word (a place → the camera flies there, a number → it counts, a
  // thing → it enters, two sides → a split, a question → its card), and no narrated stretch goes 2 s without a new
  // picture. Judged on the guessed word times before the voice is paid for, and again on the real ones before the render.
  const plan = planIntents(c, sb);
  // video-1222: the unnarrated beats move by themselves (Reel.tsx): a gauge's bars rise one by one, a poll's options slide in
  // and its badge lands; those are new pictures too (the frames GaugePic and PollPic draw them on)
  const moves = c.beats.flatMap((b, bi) => {
    const own = sb.shots.filter((s) => s.beat === bi);
    if (!own.length) return [];
    const s0 = own[0].start;
    const lenF = own.reduce((n, s) => n + Math.round(s.dur * sb.fps), 0);
    if (b.kind === "gauge") return b.roads.map((_, i) => s0 + (8 + i * 22 + 15) / sb.fps);
    if (b.kind === "poll") return [...b.options.map((_, i) => s0 + (8 + i * 12) / sb.fps), s0 + Math.max(30, lenF - LOOP - 46) / sb.fps];
    return [];
  });
  const np = narrationProblems(c, sb, plan, moves);
  add("narration", !np.length, np.length ? np.slice(0, 4).join("; ") : `${plan.clauses.length} clauses, ${plan.intents.length} visual beats, each on its word`, "جمله‌ای از راوی تصویر خودش را ندارد");
  // constant-set-1212 (Ali on revived-v3: «transition kheili sari mishan, bazan rabti nadaran, constant hefz beshe, enghad
  // ja b ja nashe»): one map table, shots of 2.5 s or more, at most one hard cut per 6 s, the table left once at most and
  // only by a camera move; and every beat shares a thing, a place or a number with the one before it
  const shp = shotProblems(c, sb);
  add("shots", !shp.length, shp.length ? shp.slice(0, 3).join("; ") : `${sb.shots.length} shots, each 2.5 s or more, one map table`, "نما خیلی کوتاه است یا ویدیو از صحنهٔ ثابت بیرون می‌پرد");
  const rp = relatedProblems(c, sb, plan);
  add("related", !rp.length, rp.length ? rp.slice(0, 3).join("; ") : "every beat shares a thing, a place or a number with the one before", "دو نمای پشت سر هم ربطی به هم ندارند");
  // narration-1211 (Ali: «زیرنویس‌ها درست‌تر و کامل‌تر باشند»): the subtitles are the narration, whole: 100 % of the said
  // words in order, each lit within 80 ms of its word, phrase lines, Persian digits
  const sp = sb.words.length ? subtitleProblems(c, sb, subtitlePages(sb, c)) : [];
  add("subtitles", !sp.length, sp.length ? sp.slice(0, 4).join("; ") : `${sb.words.length} words, all shown, drift ≤ 80 ms`, "زیرنویس همهٔ حرف راوی را درست و هم‌زمان نشان نمی‌دهد");
  // narration-1211: Persian digits on every word the Reel draws (the renderer converts the content: narration.ts faContent)
  const drawn = [...texts, ...c.beats.flatMap((b) => [...((b as { legend?: { text: string }[] }).legend ?? []).map((x) => x.text), (b as { source?: string }).source ?? ""])];
  const latinDigits = drawn.filter((x) => hasLatinDigit(faText(x)));
  add("digits", !latinDigits.length, latinDigits.length ? `Latin digits in: ${latinDigits.slice(0, 3).join(" | ")}` : "Persian digits on every word on screen", "روی صفحه عدد لاتین آمده است");
  if (c.convention === "actors") {
    const roadColours = c.beats.some((b) => b.kind === "road" && ["#ff5a4e", "#3da5ff", "#2ed3a0"].includes(b.road.color));
    add("convention", !roadColours, "colours belong to the actors", "رنگ راه‌ها و رنگ بازیگرها با هم آمده است");
  }
  return out;
}
