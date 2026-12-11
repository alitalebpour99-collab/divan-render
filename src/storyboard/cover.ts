// Which words a Reel's cover asks (owner, 3 Dec 2026: «تیتر بزرگ پرسشی فارسی»). Pure: the site (lib/social) and the
// renderer (Root.tsx «cover») both use it. The cover's own question first, then its big words, then its title; the
// first that is a question wins; when none is, the big words are used as they are (a cover never invents a question).
export type CoverText = { question?: string; big?: string; title?: string };

const isQuestion = (s?: string) => Boolean(s && /[؟?]\s*$/.test(s.trim()));
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** The cover's question: at most 9 words, so it stays big (4 lines at most). */
export function coverQuestion(c: CoverText): string {
  for (const s of [c.question, c.big, c.title]) if (isQuestion(s) && words(s!) <= 9) return s!.trim().replace(/\?$/, "؟");
  return (c.question ?? c.big ?? c.title ?? "").trim();
}

/** The reasons a cover is not ready: no question, too long. */
export function coverProblems(c: CoverText): string[] {
  const q = coverQuestion(c);
  const out: string[] = [];
  if (!q) out.push("the cover has no words");
  else if (!isQuestion(q)) out.push(`the cover does not ask: «${q}»`);
  if (q && words(q) > 9) out.push(`the cover's question is ${words(q)} words (9 at most)`);
  return out;
}
