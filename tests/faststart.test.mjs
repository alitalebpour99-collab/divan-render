// faststart.mjs on a small MP4 built box by box: the index moves in front of
// the media and every chunk offset still points at the same bytes.
//   node --test video/tests/faststart.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { faststartBytes } from "../faststart.mjs";

const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
};
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
};
const full = (type, ...parts) => box(type, Buffer.alloc(4), ...parts);

const ftyp = box("ftyp", Buffer.from("isom\0\0\x02\0isomavc1", "latin1"));
const payload = Buffer.from("CHUNK-ONE.......CHUNK-TWO.......", "latin1");
const mdat = box("mdat", payload);
const first = ftyp.length + 8;
const moovWith = (offsets) => box("moov", box("trak", box("mdia", box("minf", box("stbl", full("stco", u32(offsets.length), ...offsets.map(u32)))))));
const late = Buffer.concat([ftyp, mdat, moovWith([first, first + 16])]);

const readStco = (buf) => {
  const at = buf.indexOf("stco", 0, "latin1");
  const n = buf.readUInt32BE(at + 8);
  return Array.from({ length: n }, (_, i) => buf.readUInt32BE(at + 12 + i * 4));
};

test("the index moves to the front and the offsets follow the media", () => {
  const out = faststartBytes(late);
  assert.ok(out);
  assert.equal(out.length, late.length);
  assert.equal(out.toString("latin1", ftyp.length + 4, ftyp.length + 8), "moov");
  const offsets = readStco(out);
  assert.equal(out.toString("latin1", offsets[0], offsets[0] + 9), "CHUNK-ONE");
  assert.equal(out.toString("latin1", offsets[1], offsets[1] + 9), "CHUNK-TWO");
});

test("a file already faststart, or no MP4, is left alone", () => {
  assert.equal(faststartBytes(faststartBytes(late)), null);
  assert.equal(faststartBytes(Buffer.from("not a video")), null);
  assert.equal(faststartBytes(late.subarray(0, late.length - 3)), null);
});
