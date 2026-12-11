// The renderer of Divan's Reels. It asks the site for work, renders what it is
// given, and hands the files back; the site then shows each Reel to the owner
// and posts it at its hour. A carousel (format «cards») is drawn as stills,
// one picture per card, and handed back as slide1.jpg, slide2.jpg, …
//
// It runs on Ahura's own server as the small app «divan-video» (Dockerfile
// beside this file), by the owner's decision of 10 October 2026, and it can be
// run by hand on any machine with Node and room for a headless Chrome.
//
//   DIVAN_RENDER_SECRET=… node worker.mjs --loop     stays up: looks for work every two minutes
//   DIVAN_RENDER_SECRET=… node worker.mjs            one pass: take what waits, render, hand back, end
//   DIVAN_URL=http://localhost:3212                  another address (default https://divan.ahura.cloud)
//
// The server is shared and short of memory, so the worker is careful with it:
// one Reel at a time, one browser tab, and before each Reel it waits while
// Manshur's own video worker is rendering (QUIET_URL, its health address), so
// that two browsers never run side by side. It also looks at the machine
// itself: it does not start while memory is short or the processors are busy
// (a build of some other app, say), and it gives a render up when memory runs
// out under it. On 10 October 2026 a render and a deploy met, and every site
// on the server stopped answering for some minutes. Nothing is started in the
// server's quiet window, 16:30-18:30 UTC (quiet.mjs): Manshur's Reel window.
// This worker never posts or schedules: the site holds every Reel for the owner.
//
// Nothing of a Reel's content is printed: a Reel is the owner's to see first.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { faststart } from "./faststart.mjs";
import { finish } from "./finish.mjs";
import { GateRefusal, enforce, enforceDecision, planChecks, verdict } from "./gate.mjs";
import { contactSheets, qa as qualityGate } from "./qa.mjs";
import { dropVoice, duckOf, voiceFiles } from "./voice.mjs";
import { score } from "./music.mjs";
import { inQuiet, quietFor } from "./quiet.mjs";

const SITE = (process.env.DIVAN_URL ?? "https://divan.ahura.cloud").replace(/\/+$/, "");
const SECRET = process.env.DIVAN_RENDER_SECRET ?? "";
const LOOP = process.argv.includes("--loop");
const POLL_MS = Math.max(30, Number(process.env.POLL_SECONDS) || 120) * 1000;
const CONCURRENCY = Math.max(1, Math.min(4, Number(process.env.RENDER_CONCURRENCY) || (LOOP ? 1 : Math.min(4, os.cpus().length))));
// another renderer on the same machine: while it says it is busy, this one waits
const QUIET_URL = process.env.QUIET_URL ?? "";
const QUIET_WAIT_MS = Math.max(0, Number(process.env.QUIET_WAIT_MINUTES ?? 40)) * 60_000;
const GL = process.env.RENDER_GL || undefined;
// the machine must have this much memory free before a Reel is started, and this much while it renders
const START_FREE_MB = Number(process.env.START_FREE_MB) || 2200;
const ABORT_FREE_MB = Number(process.env.ABORT_FREE_MB) || 450;
/**
 * A Reel that has not been drawn in this long is given up and tried again
 * later, with what it had reached in the log: on 29 October a Reel of «دههٔ تو»
 * drew for half an hour and said nothing (a log on GitHub is read only once the
 * run has ended). A Reel of twenty seconds takes two to four minutes.
 */
const RENDER_MAX_MS = Number(process.env.RENDER_MAX_MS) || 15 * 60_000;
// the operator's way to keep the worker out of a window somebody else needs: no Reel is started before this moment (an ISO time)
const HOLD_UNTIL = Date.parse(process.env.HOLD_UNTIL ?? "") || 0;
const PORT = Number(process.env.PORT) || 0;
// the set style's switches (README «The set style»): the old look, the badge; DIVAN_GATE (on, warn, off) is read by gate.mjs
const SWITCHES = { ...(process.env.DIVAN_STYLE ? { style: process.env.DIVAN_STYLE } : {}), ...(process.env.DIVAN_BADGE === "off" ? { badge: false } : {}) };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { busy: false, started: new Date().toISOString(), lastLook: null, lastReel: null, rendered: 0, failed: 0 };

async function call(query, init = {}, tries = 3) {
  let last = "";
  for (let n = 1; n <= tries; n += 1) {
    try {
      const res = await fetch(`${SITE}/api/social/work${query}`, { ...init, headers: { authorization: `Bearer ${SECRET}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(180_000) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) return body;
      last = `HTTP ${res.status} ${body?.error ?? ""}`.trim();
      // a refusal will not change by asking again
      if (res.status >= 400 && res.status < 500) break;
    } catch (e) {
      last = e instanceof Error ? e.name : "error";
    }
    if (n < tries) await sleep(4000 * n);
  }
  throw new Error(`the site did not accept the call (${last})`);
}

/**
 * A track of Divan's music library (job.music, a name the site chose for the
 * Reel), fetched from the site with the render secret and kept for this run in
 * the machine's temporary folder: the tracks are licensed to Divan and are not
 * published with this repository or its runs. Null when it cannot be had; the
 * Reel then gets the synthesized score.
 */
const tracks = new Map();
async function trackFile(name) {
  if (typeof name !== "string" || !/^[a-z0-9-]{3,40}$/.test(name)) return null;
  if (tracks.has(name)) return tracks.get(name);
  try {
    const res = await fetch(`${SITE}/api/social/work?music=${encodeURIComponent(name)}`, { headers: { authorization: `Bearer ${SECRET}` }, signal: AbortSignal.timeout(60_000) });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!res.ok || bytes.length < 50_000) throw new Error(`HTTP ${res.status}`);
    const dir = path.join(os.tmpdir(), "divan-tracks");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.mp3`);
    fs.writeFileSync(file, bytes);
    tracks.set(name, file);
    return file;
  } catch (e) {
    console.log(`music ${name}: not fetched (${e instanceof Error ? e.message : e}); the synthesized score instead`);
    return null;
  }
}

/** The score of one Reel: its library track when there is one, else (or when the track cannot be read) the synthesized score. */
async function scoreOf(job, seconds, duck, set = false) {
  const track = await trackFile(job.music);
  if (track) {
    try {
      return score({ id: job.format, seconds, duck, track, set });
    } catch (e) {
      console.log(`music ${job.music}: not read (${e instanceof Error ? e.message.split("\n")[0] : e}); the synthesized score instead`);
    }
  }
  return score({ id: job.format, seconds, duck, set });
}

/**
 * The whole machine as Linux reports it: memory that can still be had, and how
 * busy the processors are. Inside a container these two files still describe
 * the host. Null where they do not exist (a developer's own computer).
 */
function machine() {
  try {
    const mem = fs.readFileSync("/proc/meminfo", "utf8");
    const freeMb = Number(/^MemAvailable: *([0-9]+)/m.exec(mem)?.[1]) / 1024;
    const load = Number(fs.readFileSync("/proc/loadavg", "utf8").split(" ")[0]);
    return Number.isFinite(freeMb) && Number.isFinite(load) ? { freeMb, load, cpus: os.cpus().length } : null;
  } catch {
    return null;
  }
}
/** Why a Reel should not be started right now, or "" when the machine has room. */
function crowded() {
  const m = machine();
  if (!m) return "";
  if (m.freeMb < START_FREE_MB) return `only ${Math.round(m.freeMb)} MB of memory is free`;
  if (m.load > Math.max(1.5, m.cpus * 0.7)) return `the processors are busy (load ${m.load.toFixed(1)} on ${m.cpus})`;
  return "";
}

/**
 * Waits while the other renderer on this machine is busy or the machine has
 * no room. True when a Reel may be started. After QUIET_WAIT_MS it stops
 * waiting: for the other renderer it then starts anyway (a Reel must not wait
 * for ever), for a crowded machine it does not (the next look is in two minutes).
 */
async function waitForQuiet() {
  const until = Date.now() + QUIET_WAIT_MS;
  let said = "";
  for (;;) {
    let busy = false;
    if (QUIET_URL) {
      try {
        const res = await fetch(QUIET_URL, { signal: AbortSignal.timeout(10_000) });
        busy = Boolean((await res.json()).busy);
      } catch {
        // it cannot be asked: it is not rendering either
      }
    }
    const why = busy ? "the other renderer is busy" : crowded();
    if (!why) {
      if (said) console.log("there is room now; starting");
      return true;
    }
    if (why !== said) console.log(`${why}; waiting`);
    said = why;
    if (Date.now() >= until) {
      if (busy && !crowded()) {
        console.log("waited long enough for the other renderer; starting anyway");
        return true;
      }
      console.log("the machine still has no room; this Reel waits for the next look");
      return false;
    }
    await sleep(30_000);
  }
}

let serveUrl = "";
async function site() {
  if (serveUrl) return serveUrl;
  serveUrl = fs.existsSync("bundle/index.html") ? path.resolve("bundle") : await bundle({ entryPoint: path.resolve("src/index.ts"), outDir: path.resolve("bundle"), publicDir: path.resolve("public") });
  fs.mkdirSync(path.join(serveUrl, "public"), { recursive: true });
  fs.mkdirSync("out", { recursive: true });
  return serveUrl;
}

/** A carousel: every card a JPEG of 1080 by 1350, in order. Returns the files. */
async function renderCards(job, serve, chromiumOptions, timeoutInMilliseconds, out) {
  const composition = await selectComposition({ serveUrl: serve, id: "cards", inputProps: job.props, chromiumOptions, timeoutInMilliseconds });
  for (let frame = 0; frame < composition.durationInFrames; frame += 1) {
    const output = path.resolve("out", `${job.name}-${frame + 1}.jpg`);
    out.push(output);
    await renderStill({ composition, serveUrl: serve, output, frame, inputProps: job.props, imageFormat: "jpeg", jpegQuality: 92, chromiumOptions, timeoutInMilliseconds });
  }
  return out;
}

async function render(job) {
  const t0 = Date.now();
  const serve = await site();
  if (job.format === "cards") return renderPictures(job, serve, t0);
  const video = path.resolve("out", `${job.name}.mp4`);
  const cover = path.resolve("out", `${job.name}.jpg`);
  // the small upright picture Telegram shows before the video plays (320 wide, 9:16)
  const thumb = path.resolve("out", `${job.name}-thumb.jpg`);
  const music = `music-${job.name}.wav`;
  const chromiumOptions = { gl: GL };
  // the server is slow and shared: the page gets two minutes to draw a frame before a render counts as stuck (the default half minute failed a Reel on a busy day)
  const timeoutInMilliseconds = 120_000;
  // while the Reel renders the machine is watched: two looks in a row with almost no memory left end the render
  const { cancelSignal, cancel } = makeCancelSignal();
  let tight = 0;
  let gaveUp = false;
  let slow = false;
  let quiet = false;
  // where the render is, for the log: each stage, then every tenth of the frames with the time it took
  let reached = "start";
  const step = (what) => {
    reached = what;
    console.log(`Reel ${job.id} (${job.format}): ${what} after ${Math.round((Date.now() - t0) / 1000)} s`);
  };
  const tooLong = setTimeout(() => {
    slow = true;
    console.log(`Reel ${job.id}: still drawing after ${Math.round(RENDER_MAX_MS / 60_000)} min (${reached}); giving this render up`);
    cancel();
  }, RENDER_MAX_MS);
  const watch = setInterval(() => {
    // Manshur's Reel window opened while this Reel was still drawing (quiet.mjs): given up, offered again afterwards
    if (inQuiet() && !quiet) {
      quiet = true;
      console.log(`Reel ${job.id}: the quiet window began (${reached}); giving this render up`);
      cancel();
    }
    const m = machine();
    tight = m && m.freeMb < ABORT_FREE_MB ? tight + 1 : 0;
    if (tight >= 2 && !gaveUp) {
      gaveUp = true;
      console.log(`Reel ${job.id}: the machine has almost no memory left; giving this render up`);
      cancel();
    }
  }, 20_000);
  try {
    // the tile for the profile grid
    // a tile without its big words comes from a site that does not know the set style yet: that Reel keeps the classic look
    const sw = { ...SWITCHES, ...(job.cover && !job.cover.big ? { style: "classic" } : {}) };
    const tileProps = { ...job.cover, ...sw };
    const tile = await selectComposition({ serveUrl: serve, id: "cover", inputProps: tileProps, chromiumOptions, timeoutInMilliseconds });
    await renderStill({ composition: tile, serveUrl: serve, output: cover, inputProps: tile.props, imageFormat: "jpeg", jpegQuality: 92, chromiumOptions, timeoutInMilliseconds, cancelSignal });
    step("tile drawn");
    // the same tile, small, for the chat preview; a Reel goes without it when it cannot be drawn
    await renderStill({ composition: tile, serveUrl: serve, output: thumb, inputProps: tile.props, imageFormat: "jpeg", jpegQuality: 80, scale: 320 / tile.width, chromiumOptions, timeoutInMilliseconds, cancelSignal }).catch(() => fs.rmSync(thumb, { force: true }));
    // the score is made for this Reel's own length
    // the narrator's lines go in first: the composition places them, and waits for them, which sets the Reel's length
    const voiceIn = voiceFiles(job.voice, path.join(serve, "public"), job.name);
    const first = await selectComposition({ serveUrl: serve, id: job.format, inputProps: { ...job.props, ...sw, voiceIn }, chromiumOptions, timeoutInMilliseconds });
    const seconds = first.durationInFrames / first.fps;
    const plan = first.props.plan;
    // the set style's plan is checked before anything is drawn: a Reel that cannot pass is not drawn at all
    if (plan && (process.env.DIVAN_GATE || "on") === "on") {
      const early = { checks: planChecks(plan, String(job.cover?.big ?? "")) };
      if (early.checks.some((c) => !c.ok)) {
        for (const c of early.checks.filter((x) => !x.ok)) console.log(`gate FAIL ${c.id}: ${c.detail}`);
        throw new GateRefusal(verdict(early));
      }
    }
    if (plan) step(`set style: ${plan.shots.length} shots, ${plan.sfx.length} effects`);
    // a decision Reel's own checks, made with its timeline: one that cannot pass is not drawn
    const qc = first.props.qc;
    if (Array.isArray(qc) && (process.env.DIVAN_GATE || "on") === "on" && qc.some((c) => !c.ok)) {
      for (const c of qc.filter((x) => !x.ok)) console.log(`gate FAIL ${c.id}: ${c.detail}`);
      throw new GateRefusal(verdict({ checks: qc }));
    }
    fs.writeFileSync(path.join(serve, "public", music), await scoreOf(job, seconds, duckOf(first), Boolean(plan) || first.props.drone === true));
    const inputProps = { ...job.props, ...sw, voiceIn, music };
    const composition = await selectComposition({ serveUrl: serve, id: job.format, inputProps, chromiumOptions, timeoutInMilliseconds });
    step(`${composition.durationInFrames} frames, ${(composition.props.voice ?? []).length} lines of the narrator`);
    let tenth = 0;
    const onProgress = ({ renderedFrames }) => {
      const now = Math.floor((renderedFrames / composition.durationInFrames) * 10);
      if (now > tenth) {
        tenth = now;
        step(`frame ${renderedFrames} of ${composition.durationInFrames}`);
      }
    };
    await renderMedia({ composition, serveUrl: serve, codec: "h264", crf: 20, pixelFormat: "yuv420p", audioCodec: "aac", audioBitrate: "160k", inputProps, outputLocation: video, concurrency: CONCURRENCY, chromiumOptions, cancelSignal, timeoutInMilliseconds, onProgress,
      // the AI plates (OffthreadVideo) would otherwise take half the free memory for their frame cache: on the 4 GB shared render
      // worker the compositor was killed at frame 562 of 1124 (11 Dec 2026); render.mjs has always capped it like this
      offthreadVideoCacheSizeInBytes: Number(process.env.RENDER_VIDEO_CACHE_MB ?? 192) * 1024 * 1024, offthreadVideoThreads: 1 });
    console.log(`Reel ${job.id}: ${finish(video, seconds)}`);
    // the index in front of the media, so the Reel starts playing before it has all arrived (no ffmpeg here)
    console.log(`Reel ${job.id}: ${faststart(video)}`);
    // the set style's gate on the finished file: a Reel that fails is not handed back, the owner reads why in plain Persian
    if (Array.isArray(composition.props.qc)) {
      const result = enforceDecision({ qc: composition.props.qc, file: video });
      step(result?.ok ? "gate passed" : "gate reported");
    }
    // the storyboard engine's quality gate on the file, and the contact sheet the site's vision judge scores (lib/social/judge.ts)
    let quality = null;
    if (composition.props.storyboard) {
      quality = qualityGate(video, composition.props.storyboard);
      for (const c of quality.checks) console.log(`qa ${c.ok ? "pass" : "FAIL"} ${c.id}: ${c.detail}`);
      // two frames a second, 20 s a sheet: «sheet», «sheet2», «sheet3» (the site's judge reads them in order)
      const sheets = contactSheets(video, path.resolve("out", `${job.name}-sheet`)).slice(0, 3);
      for (const [i, s] of sheets.entries()) {
        await call(`?id=${job.id}&file=${i ? `sheet${i + 1}` : "sheet"}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: fs.readFileSync(s) });
        fs.rmSync(s, { force: true });
      }
    }
    if (composition.props.plan) {
      const result = enforce({ plan: composition.props.plan, file: video, cover: String(job.cover?.big ?? "") });
      step(result?.ok ? "gate passed" : "gate reported");
    }
    for (const [kind, file, type] of [
      ["video", video, "video/mp4"],
      ["cover", cover, "image/jpeg"],
    ]) {
      await call(`?id=${job.id}&file=${kind}`, { method: "POST", headers: { "content-type": type }, body: fs.readFileSync(file) });
    }
    // optional: a site that does not know «thumb» yet refuses it, and Telegram then draws its own
    if (fs.existsSync(thumb) && fs.statSync(thumb).size < 200_000) {
      await call(`?id=${job.id}&file=thumb`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: fs.readFileSync(thumb) }, 1).catch(() => step("thumb not taken"));
    }
    await call(`?id=${job.id}&done=1`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seconds, ...(quality ? { qa: quality } : {}) }) });
    state.rendered += 1;
    console.log(`Reel ${job.id} (${job.format}): ${seconds.toFixed(1)} s of video, ${(fs.statSync(video).size / 1e6).toFixed(1)} MB, rendered and handed back in ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    state.failed += 1;
    // the message of a render error may quote the content: only its first line, cut short, goes to the site, and none of it to the log
    const reason = e instanceof GateRefusal ? e.message : gaveUp ? "the server ran short of memory; the render was given up and will be tried again" : quiet ? "the render ran into the server's quiet window (16:30-18:30 UTC); it will be tried again after it" : slow ? `drawing took longer than ${Math.round(RENDER_MAX_MS / 60_000)} minutes (${reached}); it will be tried again` : String(e instanceof Error ? e.message : e).split("\n")[0].slice(0, 240);
    console.log(`Reel ${job.id} (${job.format}): failed after ${Math.round((Date.now() - t0) / 1000)} s`);
    // a refusal of the gate (on the plan or on the file) would come back the same on every try (the same props, the same kept
    // voice): it says so (`final`), and the site fails it at once instead of drawing it twice more (2026-12-11, «check before you make»)
    await call(`?id=${job.id}&failed=1`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ error: reason, ...(e instanceof GateRefusal ? { final: true } : {}) }) }).catch(() => undefined);
  } finally {
    clearInterval(watch);
    clearTimeout(tooLong);
    for (const file of [video, cover, thumb, path.join(serve, "public", music)]) fs.rmSync(file, { force: true });
    dropVoice(path.join(serve, "public"), job.name);
    state.lastReel = new Date().toISOString();
  }
}

/** A carousel from claim to hand-back: the pictures, the first one again as the cover, then done. */
async function renderPictures(job, serve, t0) {
  const chromiumOptions = { gl: GL };
  const timeoutInMilliseconds = 120_000;
  const files = [];
  try {
    await renderCards(job, serve, chromiumOptions, timeoutInMilliseconds, files);
    for (const [i, file] of files.entries()) await call(`?id=${job.id}&file=slide${i + 1}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: fs.readFileSync(file) });
    await call(`?id=${job.id}&file=cover`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: fs.readFileSync(files[0]) });
    await call(`?id=${job.id}&done=1`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pictures: files.length }) });
    state.rendered += 1;
    console.log(`post ${job.id} (cards): ${files.length} pictures, rendered and handed back in ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    state.failed += 1;
    const reason = String(e instanceof Error ? e.message : e).split("\n")[0].slice(0, 240);
    console.log(`post ${job.id} (cards): failed after ${Math.round((Date.now() - t0) / 1000)} s`);
    await call(`?id=${job.id}&failed=1`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ error: reason }) }).catch(() => undefined);
  } finally {
    for (const file of files) fs.rmSync(file, { force: true });
    state.lastReel = new Date().toISOString();
  }
}

/** One pass: the waiting Reels, one after another. Returns how many it took. */
async function pass() {
  let taken = 0;
  if (Date.now() < HOLD_UNTIL) return taken;
  for (;;) {
    // never inside the server's quiet window (16:30-18:30 UTC, Manshur's Reels), nor so close before it that a Reel would still be drawing then
    const hush = quietFor();
    if (hush) {
      if (!taken) console.log(`quiet window ${hush} UTC: no Reel is started now`);
      return taken;
    }
    // a look first: it costs the site nothing and claims nothing
    const { waiting } = await call("?peek=1&can=story");
    state.lastLook = new Date().toISOString();
    if (!waiting) return taken;
    if (!(await waitForQuiet())) return taken;
    // the wait for the other renderer may have run up to the quiet window
    if (quietFor()) return taken;
    // this bundle holds the Story's composition and the carousel's, and says so: the site hands them only to a renderer that can draw them
    const { jobs } = await call("?max=1&can=story");
    if (!jobs?.length) return taken;
    state.busy = true;
    try {
      await render(jobs[0]);
    } finally {
      state.busy = false;
    }
    taken += 1;
    // never more than a handful in one pass: something that fails for ever must not spin
    if (taken >= 6) return taken;
  }
}

if (!SECRET) {
  console.error("DIVAN_RENDER_SECRET is not set");
  process.exitCode = 2;
} else if (!LOOP) {
  const taken = await pass();
  console.log(taken ? `${taken} Reel(s) taken` : "nothing to render");
  if (state.failed) process.exitCode = 1;
} else {
  // the platform asks this address whether the worker is alive; it tells nothing of a Reel
  if (PORT) http.createServer((req, res) => (req.url === "/health" ? res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, ...state })) : res.writeHead(404).end())).listen(PORT, () => console.log(`divan video worker: health on :${PORT}`));
  console.log(`divan video worker: looking at ${SITE} every ${POLL_MS / 1000} s, ${CONCURRENCY} tab(s)${QUIET_URL ? ", waiting for the other renderer" : ""}`);
  await site();
  for (;;) {
    try {
      await pass();
    } catch (e) {
      // the site is restarting, or the network is away: tried again at the next look
      console.log("no pass:", e instanceof Error ? e.message.slice(0, 120) : "error");
    }
    await sleep(POLL_MS);
  }
}
