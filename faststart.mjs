// Moves an MP4's index (moov) in front of its media (mdat), as ffmpeg's
// `-movflags +faststart` does, in plain Node: this worker's image has no
// ffmpeg on its path (finish.mjs then does nothing), and a Reel whose index
// sits at the end cannot start playing in Telegram or Instagram before the
// whole file has arrived.
//
// Every chunk offset (stco, co64) is moved by the index's own size. A file that
// is already faststart, or that this cannot rewrite safely (a 32-bit offset
// that would overflow, a second mdat after the index), is left as it is.
import fs from "node:fs";

function boxes(buf, from, to) {
  const out = [];
  let at = from;
  while (at + 8 <= to) {
    let size = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    let body = at + 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(at + 8));
      body = at + 16;
    } else if (size === 0) size = to - at;
    if (size < body - at || at + size > to) return null;
    out.push({ type, start: at, body, end: at + size });
    at += size;
  }
  return at === to ? out : null;
}

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);

/** Adds `shift` to every chunk offset inside a copy of the moov box. Returns false when one would not fit. */
function shiftOffsets(moov, from, to, shift) {
  const list = boxes(moov, from, to);
  if (!list) return false;
  for (const b of list) {
    if (CONTAINERS.has(b.type)) {
      if (!shiftOffsets(moov, b.body, b.end, shift)) return false;
    } else if (b.type === "stco") {
      const n = moov.readUInt32BE(b.body + 4);
      for (let i = 0; i < n; i += 1) {
        const at = b.body + 8 + i * 4;
        const v = moov.readUInt32BE(at) + shift;
        if (v > 0xffffffff) return false;
        moov.writeUInt32BE(v, at);
      }
    } else if (b.type === "co64") {
      const n = moov.readUInt32BE(b.body + 4);
      for (let i = 0; i < n; i += 1) {
        const at = b.body + 8 + i * 8;
        moov.writeBigUInt64BE(moov.readBigUInt64BE(at) + BigInt(shift), at);
      }
    }
  }
  return true;
}

/** The same MP4 with its index first, or null when it already is (or cannot be rewritten safely). Pure. */
export function faststartBytes(buf) {
  try {
    const top = boxes(buf, 0, buf.length);
    if (!top) return null;
    const mi = top.findIndex((b) => b.type === "moov");
    const di = top.findIndex((b) => b.type === "mdat");
    if (mi < 0 || di < 0 || mi < di) return null;
    if (top.slice(mi + 1).some((b) => b.type === "mdat")) return null;
    const moovBox = top[mi];
    const moov = Buffer.from(buf.subarray(moovBox.start, moovBox.end));
    const size = moovBox.end - moovBox.start;
    if (!shiftOffsets(moov, moovBox.body - moovBox.start, size, size)) return null;
    // the file type first, then the index, then everything else in its order
    const head = top.filter((b) => b.type === "ftyp");
    const rest = top.filter((b) => b.type !== "ftyp" && b.type !== "moov");
    // a box between ftyp and mdat that is not ftyp shifts too: all of it now sits after the index
    if (head.length !== 1 || top[0].type !== "ftyp") return null;
    return Buffer.concat([buf.subarray(head[0].start, head[0].end), moov, ...rest.map((b) => buf.subarray(b.start, b.end))]);
  } catch {
    return null;
  }
}

/** Rewrites the file in place when its index is at the end. Returns what it did, in a few words for the log. */
export function faststart(file) {
  const out = faststartBytes(fs.readFileSync(file));
  if (!out) return "faststart: as it was";
  fs.writeFileSync(file, out);
  return "faststart: index moved to the front";
}
