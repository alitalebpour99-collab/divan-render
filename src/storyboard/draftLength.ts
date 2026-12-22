// How long a draft will run, before any voice exists (review of #36, 4 Dec 2026): the writers measure their draft
// as the director will time it and send a long one back to the model once (checks.ts lengthRetry). The lines are
// timed at the narrator's MEASURED pace (checks.ts LETTERS_PER_SECOND), not at guessWords' 13 letters a second, which
// is a third too fast for the real voice. The renderer's check, on the real take, stays the last word.
// Pure: the site (lib/agents) and the tests read it.
import { direct, guessWords, type VoiceLine } from "./director";
import { enrich } from "./enrich";
import { fromDecision } from "./fromDecision";
import { LETTERS_PER_SECOND, lengthProblem, storyboardChecks } from "./checks";
import type { ReelContent } from "./types";
import type { DecisionProps } from "../decision/types";

const isStoryboard = (p: ReelContent | DecisionProps): p is ReelContent => (p as ReelContent).engine === "storyboard";
/** guessWords times a word at (letters + 1) / 13 s */
const GUESS_RATE = 13;

/** The narrator's lines as the voice would read them: guessed words stretched to the measured pace. */
export function paceLines(c: ReelContent, fps = 30): VoiceLine[] {
  const k = GUESS_RATE / LETTERS_PER_SECOND;
  return c.beats.flatMap((b) => {
    if (!b.say) return [];
    let at = 0;
    const words = guessWords(b.say, fps).map((w) => {
      const frames = Math.round(w.frames * k);
      const out = { text: w.text, from: at, frames };
      at += frames;
      return out;
    });
    return words.length ? [{ file: `draft-${b.cue}`, cue: b.cue, frames: at, words }] : [];
  });
}

/** The seconds a draft will run as the renderer would direct it with the narrator reading at the measured pace. */
export function draftSeconds(p: ReelContent | DecisionProps): number {
  const c = enrich(isStoryboard(p) ? p : fromDecision(p));
  const sb = direct(c, paceLines(c));
  return sb.total / sb.fps;
}

/** A draft's length verdict: its seconds and, when it does not fit, why. */
export function draftLength(p: ReelContent | DecisionProps): { seconds: number; problem: { detail: string; fa: string } | null } {
  const seconds = draftSeconds(p);
  const platform = isStoryboard(p) ? (p.platform ?? "reels") : "reels";
  return { seconds, problem: lengthProblem(seconds, platform) };
}

/**
 * video-1222 (Reel 210, 22 Dec 2026: the voice was paid for, then the renderer refused the Reel on «hook-short» and
 * «narration»): every check that the plan alone can judge runs on the draft at the narrator's measured pace, before any
 * voice. Left out: the checks that need the real take (sync to its words, its first frame, the end after its last word).
 */
const NEEDS_TAKE = new Set(["sync", "voice-zero", "end", "acts"]);
export function draftChecks(p: ReelContent | DecisionProps): { id: string; detail: string }[] {
  const c = enrich(isStoryboard(p) ? p : fromDecision(p));
  const sb = direct(c, paceLines(c));
  return storyboardChecks(c, sb).filter((x) => !x.ok && !NEEDS_TAKE.has(x.id)).map((x) => ({ id: x.id, detail: x.detail }));
}

/** What the writer is told when its draft fails a plan check: the problems in plain words, and how to fix the usual ones. */
export function checksRetry(problems: { id: string; detail: string }[]): string {
  const hint: Record<string, string> = {
    "hook-short": `the narrator's FIRST line (cue start) must be said within 2.6 s: at most ${Math.floor(2.6 * LETTERS_PER_SECOND)} letters, one short sentence with the place and the event; move the rest to the next line`,
    narration: "every clause must name something the screen can show on its word (a place, a number, a side, a thing); split a long clause or name the thing",
    related: "each line must share a place, a thing or a number with the line before",
    captions: "write the narrated lines exactly as they should appear on screen",
  };
  const lines = problems.slice(0, 6).map((x) => `- ${x.id}: ${x.detail}${hint[x.id] ? ` (fix: ${hint[x.id]})` : ""}`);
  return `YOUR LAST DRAFT FAILED THESE CHECKS BEFORE ANY VOICE WAS MADE:\n${lines.join("\n")}\nWrite it again with the same facts and sources, fixing exactly these.`;
}
