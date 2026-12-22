// constant-set-1212 r8 (Ali, 13 Dec: every border, sea, island and coast accurate): checkpoints on the close map of the
// strait. Each coastal town's real point lies on the drawn land or within a few px of its coast at a strait close-up
// (span 2°, 1080 px wide), the islands of the strait are land, and the waters carry their right names.
import test from "node:test";
import assert from "node:assert/strict";
import { geoContains } from "d3-geo";
import { closeWorld, ISLETS } from "../src/map-engine/world.ts";
import { PLACES_FA } from "../src/map-engine/names.ts";

// a few px: 8 px at a 2° close-up is 1.6 km, the generalisation of the 1:10m coast itself (Natural Earth's 1:10m
// Hormuz coast puts Bandar Abbas's point 7 px out to sea too); a town off its coast by more fails
const SPAN = 2, PX = 8;
const near = (land, [lon, lat], px = PX) => {
  const cos = Math.cos((lat * Math.PI) / 180), ppd = 1080 / SPAN; // px per degree of longitude at the frame
  if (geoContains(land, [lon, lat])) return true;
  for (let r = 1; r <= px; r++) for (let a = 0; a < 16; a++) {
    const th = (a / 16) * 2 * Math.PI;
    if (geoContains(land, [lon + (r * Math.cos(th)) / ppd, lat + (r * Math.sin(th) * cos) / ppd])) return true;
  }
  return false;
};

test("r8: Bandar Abbas, Qeshm, Khasab and Fujairah sit on the drawn coast (within 8 px at a 2° close-up)", () => {
  const { land } = closeWorld();
  const towns = { "Bandar Abbas": [56.2808, 27.1832], Qeshm: [56.2717, 26.9581], Khasab: [56.2483, 26.1795], Fujairah: [56.3418, 25.1288] };
  for (const [n, p] of Object.entries(towns)) assert.ok(near(land, p), `${n} ${p} is not on the drawn coast`);
});

test("r8: the strait's islands are land on the close map", () => {
  const { land } = closeWorld();
  const islands = { Qeshm: [55.9, 26.8], Larak: [56.355, 26.855], Hormuz: [56.46, 27.06], Hengam: [55.88, 26.65], "Abu Musa": [55.03, 25.875] };
  for (const [n, p] of Object.entries(islands)) assert.ok(near(land, p, 2), `${n} is drawn as sea`);
  for (const id of ["greater-tunb", "lesser-tunb", "farsi"]) assert.ok(ISLETS.some((x) => x.id === id), `${id} has no islet`);
});

test("r8: the waters' names: «خلیج فارس», «تنگهٔ هرمز», «دریای عمان»", () => {
  assert.equal(PLACES_FA.persianGulf.t, "خلیج فارس");
  assert.equal(PLACES_FA.hormuz.t, "تنگهٔ هرمز");
  assert.equal(PLACES_FA.gulfOfOman.t, "دریای عمان");
});
