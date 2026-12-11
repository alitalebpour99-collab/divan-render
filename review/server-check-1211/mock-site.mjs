// A stand-in for divan.ahura.cloud's /api/social/work, for one test Reel on the server (11 Dec 2026): it hands the real
// worker (worker.mjs, unchanged) ONE job made from a review folder and keeps what comes back in --out. Nothing reaches the
// site, nothing is posted, queued or scheduled. The worker runs exactly as in production: plan gate, render, file gates,
// contact sheets, hand-back.
//   node review/server-check-1211/mock-site.mjs --port 3299 --job review/week-1205/divan-1205-c --out /tmp/out
// MOCK_SECRET (env): the bearer the worker must send (any random string; the worker gets the same as DIVAN_RENDER_SECRET).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const flag = (n, d) => (process.argv.indexOf(n) > 0 ? process.argv[process.argv.indexOf(n) + 1] : d);
const PORT = Number(flag("--port", "3299"));
const DIR = path.resolve(flag("--job", "review/week-1205/divan-1205-c"));
const OUT = path.resolve(flag("--out", "out/server-check"));
const BUNDLE = path.resolve(flag("--bundle", "bundle"));
const SECRET = process.env.MOCK_SECRET ?? "";
if (SECRET.length < 24) throw new Error("MOCK_SECRET (24+ characters) is not set");
fs.mkdirSync(OUT, { recursive: true });

const id = path.basename(DIR);
const props = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), "utf8"));
// a plate whose clip is not in the bundle is left out, as the site's job would have it
for (const b of props.beats ?? []) if (b.plate && !fs.existsSync(path.join(BUNDLE, "public", b.plate.src))) {
  console.log(`[mock] no clip, plate left out: ${b.plate.src}`);
  delete b.plate;
}
const cover = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.cover.json`), "utf8"));
const voice = JSON.parse(fs.readFileSync(path.join(DIR, "voice.json"), "utf8"));
const job = { id: 1, format: props.format ?? "decision", name: "reel-1", props, cover, voice, music: null };
let handed = false;
const log = (...a) => console.log("[mock]", ...a);

const send = (res, code, body) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
const body = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname !== "/api/social/work") return send(res, 404, { ok: false });
    if ((req.headers.authorization ?? "") !== `Bearer ${SECRET}`) return send(res, 403, { ok: false, error: "forbidden" });
    const p = u.searchParams;
    if (req.method === "GET") {
      if (p.get("music")) return send(res, 404, { ok: false, error: "no_track" });
      if (p.get("peek")) return send(res, 200, { ok: true, waiting: handed ? 0 : 1 });
      const jobs = handed ? [] : [job];
      handed = true;
      log(`job handed out: ${jobs.length}`);
      return send(res, 200, { ok: true, jobs });
    }
    const b = await body(req);
    const file = p.get("file");
    if (file) {
      const ext = file === "video" ? "mp4" : "jpg";
      fs.writeFileSync(path.join(OUT, `${file}.${ext}`), b);
      log(`file ${file}: ${b.length} bytes`);
      return send(res, 200, { ok: true });
    }
    if (p.get("done")) {
      fs.writeFileSync(path.join(OUT, "done.json"), b);
      log("done: held for the owner (a test: nothing reaches the site)");
      return send(res, 200, { ok: true });
    }
    if (p.get("failed")) {
      fs.writeFileSync(path.join(OUT, "failed.json"), b);
      log("failed");
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { ok: false });
  })
  .listen(PORT, "127.0.0.1", () => log(`one job (${id}) on 127.0.0.1:${PORT}`));
