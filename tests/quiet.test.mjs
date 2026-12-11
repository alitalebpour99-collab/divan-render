import { test } from "node:test";
import assert from "node:assert/strict";
import { inQuiet, quietFor, windows } from "../quiet.mjs";

const at = (hhmm) => new Date(`2026-12-11T${hhmm}:00Z`);

test("the 16:30-18:30 UTC window and its 30 minute lead", () => {
  assert.equal(quietFor(at("15:59"), "16:30-18:30", 30), null);
  assert.equal(quietFor(at("16:00"), "16:30-18:30", 30), "16:30-18:30");
  assert.equal(quietFor(at("17:10"), "16:30-18:30", 30), "16:30-18:30");
  assert.equal(quietFor(at("18:29"), "16:30-18:30", 30), "16:30-18:30");
  assert.equal(quietFor(at("18:30"), "16:30-18:30", 30), null);
  assert.equal(quietFor(at("09:00"), "16:30-18:30", 30), null);
});

test("a render running into the window is given up; off means none", () => {
  assert.equal(inQuiet(at("16:29"), "16:30-18:30"), false);
  assert.equal(inQuiet(at("16:30"), "16:30-18:30"), true);
  assert.equal(inQuiet(at("18:30"), "16:30-18:30"), false);
  assert.deepEqual(windows("off"), []);
  assert.equal(quietFor(at("17:00"), "off", 30), null);
});

test("a window past midnight", () => {
  assert.equal(quietFor(at("23:50"), "23:30-00:30", 0), "23:30-00:30");
  assert.equal(quietFor(at("00:10"), "23:30-00:30", 0), "23:30-00:30");
  assert.equal(quietFor(at("01:00"), "23:30-00:30", 0), null);
});
