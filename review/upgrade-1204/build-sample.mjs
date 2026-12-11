// upgrade-1204 sample (owner 4 Dec 2026: «veo okye ... 10 beresan»): «سه نفتکش در یک روز؛ کدام مسیر امن است؟», the strait
// template with three Veo plates (the map-table objects) under the code's map, figures and captions. A test only: nothing
// is posted, scheduled or queued. Sources (opened 4 Dec 2026):
//  - Tasnim (IRGC Navy statement), 1 Dec 2026 (۱۰ آذر ۱۴۰۵): three tankers struck naval mines in one day, off Musandam and
//    north of Khasab, on an «unauthorized southern route».
//    https://www.tasnimnews.ir/en/news/2026/12/01/3762917/third-tanker-explodes-in-southern-strait-of-hormuz-in-one-day/amp
//  - IBTimes UK, 1 Dec 2026: no independent confirmation; CENTCOM (29 Nov = ۸ آذر): «primary shipping routes ... remained
//    free of mines»; CENTCOM: more than 4,000 commercial vessels passed under US protection in recent months.
//    https://www.ibtimes.co.uk/iran-claims-tankers-hit-sea-mines-near-hormuz-1836039
// The take text (voice.json) is the say-text with harakat where the lexicon asks (ahura-video-qc G3); captions show the plain say.
import fs from "node:fs";
const SRC_IRGC = "سپاه به نقل از تسنیم، ۱۰ آذر ۱۴۰۵؛ تأیید مستقل ندارد؛ جای نشانه تقریبی است";
const SRC_US = "ارتش آمریکا (سنتکام) به نقل از آی‌بی‌تایمز، ۱۰ آذر ۱۴۰۵";
const look = { lon: 56.45, lat: 26.3, span: 1.6 };
const c = {
  format: "decision", engine: "storyboard", template: "strait", convention: "actors", room: "map",
  video_id: "divan-upgrade-1204-hormuz-mines", kicker: "تنگه", date: "۱۳ آذر ۱۴۰۵", badge: "دیوان",
  concept: {
    one_line: "سپاه: سه نفتکش در یک روز به مین خوردند؛ آمریکا: مسیرهای اصلی بی‌مین است", idea_family: "route-and-strait",
    hook: { type: "odd-number", text: "سه نفتکش، یک روز؛ کدام مسیر امن؟" },
    anchor: { asset: "map:hormuz", regions: ["تنگهٔ هرمز", "خصب", "مسندم"] },
    beats: ["هوک: نفتکش روی میز نقشه (ویدیوی هوش مصنوعی)", "نقشه: ادعای سپاه، شمال خصب", "مین روی میز (ویدیوی هوش مصنوعی): مسیر جنوبی", "نقشه: سنتکام، مسیرهای اصلی", "عدد: بیش از ۴٬۰۰۰ کشتی با اسکورت (ویدیوی هوش مصنوعی)", "نظرسنجی: کدام مسیر؟"],
    twist_at_beat: 3, ending: { type: "loop-to-hook", line: "کدام مسیر؟" },
    new_because: ["سه انفجار در یک روز، ۱۰ آذر", "دو روایت روبه‌روی هم: سپاه و سنتکام"], objects: ["tanker", "mine"],
  },
  beats: [
    { kind: "hook", cue: "start", say: "سه نفتکش در یک روز؛ کدام مسیر امن است؟", look, from: { lon: 56.6, lat: 26.4, span: 3 }, title: "سه نفتکش، یک روز؛ کدام مسیر امن؟", region: "hormuz",
      marks: [{ kind: "fill", a3: "IRN", color: "#ffb020" }, { kind: "fill", a3: "OMN", color: "#5c7fa8" }, { kind: "label", t: "تنگهٔ هرمز", lon: 56.75, lat: 26.55 }],
      plate: { src: "plates/v1.mp4", from: 1.5, rate: 1, shows: "a scale-model VLCC sailing across the night map-table strait (Veo 3.1 fast)" } },
    { kind: "map", cue: "m0", say: "دهم آذر، سپاه گفت سه نفتکش نزدیک خصب به مین خوردند.", look, caption: "ادعای سپاه", source: SRC_IRGC,
      marks: [{ kind: "pins", points: [{ lon: 56.3, lat: 26.36 }], color: "#ff4d40", area: true }, { kind: "callout", lon: 56.3, lat: 26.36, bold: "سه نفتکش، شمال خصب", sub: "به گفتهٔ سپاه، ۱۰ آذر", color: "#ffb020", a3: "IRN" }] },
    { kind: "map", cue: "m1", say: "به گفتهٔ سپاه، از مسیر جنوبی بی‌اجازه می‌رفتند.", look, caption: "مسیر جنوبی", source: SRC_IRGC,
      marks: [{ kind: "label", t: "مسندم", lon: 56.22, lat: 26.05 }],
      plate: { src: "plates/v2.mp4", from: 1.5, rate: 1, shift: -200, shows: "a scale-model naval mine bobbing on the map-table water, a tanker model passing (Veo 3.1 fast)" } },
    { kind: "map", cue: "m2", say: "ارتش آمریکا هشتم آذر گفته بود مسیرهای اصلی مین ندارد؛ منبع مستقلی انفجارها را تأیید نکرده.", look: { lon: 56.6, lat: 26.3, span: 2.0 }, caption: "روایت دوم", source: SRC_US,
      marks: [{ kind: "callout", lon: 56.62, lat: 26.42, bold: "مسیرهای اصلی بی‌مین", sub: "به گفتهٔ ارتش آمریکا، ۸ آذر", color: "#3d8fe0", a3: "USA" }],
      plate: { src: "plates/v4.mp4", from: 2.4, rate: 0.75, until: 8, shift: -80, shows: "an escort-ship model leading tanker models down the open channel of the map-table strait (Veo 3.1 fast, chained from V3)" } },
    { kind: "number", cue: "n0", say: "در این ماه‌ها بیش از چهار هزار کشتی با اسکورت آمریکا از تنگه گذشتند.", big: "بیش از ۴٬۰۰۰", unit: "کشتی با اسکورت آمریکا", text: "در ماه‌های اخیر، به گفتهٔ ارتش آمریکا", source: SRC_US,
      plate: { src: "plates/v3.mp4", from: 2.6, rate: 1, shift: -120, shows: "a column of scale-model tankers with an escort ship on the map-table strait (Veo 3.1 fast)" } },
    { kind: "poll", cue: "ask", say: "اگر کشتی‌دار بودی، کدام مسیر را می‌رفتی؟", q: "کدام مسیر را می‌رفتی؟",
      options: [{ key: "الف", color: "#ffb020", title: "مسیر ایران" }, { key: "ب", color: "#3d8fe0", title: "جنوبی، اسکورت‌دار" }, { key: "ج", color: "#2ed3a0", title: "صبر" }], chip: "نظرت را بنویس", site: "divan.ahura.cloud" },
  ],
};
// the narrator's take: the same words, with harakat on the words the lexicon (divan.tsv) or the ear asks for
const harakat = [["خصب", "خَصَب"], ["نفتکش", "نَفت‌کِش"], ["بی‌اجازه", "بی‌اِجازه"], ["اسکورت", "اِسکورت"], ["مستقلی", "مُستَقِلّی"], ["کشتی‌دار", "کِشتی‌دار"], ["هشتم", "هَشتُم"], ["دهم", "دَهُم"]];
const marked = (s) => harakat.reduce((t, [a, b]) => t.split(a).join(b), s);
const lines = c.beats.map((b) => ({ cue: b.cue, text: marked(b.say) }));
fs.writeFileSync(new URL("./divan-hormuz-1204.json", import.meta.url), JSON.stringify(c, null, 1));
fs.writeFileSync(new URL("./take-lines.json", import.meta.url), JSON.stringify(lines, null, 1));
fs.writeFileSync(new URL("./divan-hormuz-1204.cover.json", import.meta.url), JSON.stringify({ format: "decision", kicker: "تنگه", big: "سه نفتکش در یک روز؛ کدام مسیر امن است؟", question: "سه نفتکش در یک روز؛ کدام مسیر امن است؟", prop: null, colors: ["#ffb020", "#3d8fe0", "#2ed3a0"] }));
console.log("letters said:", c.beats.reduce((n, b) => n + b.say.length + 1, 0));
