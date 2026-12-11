// The second outline of the map's accuracy check (owner, 3 Dec 2026: «geoBoundaries + Natural Earth»): geoBoundaries'
// gbOpen ADM0 outlines of Iran and its neighbours, as one small TopoJSON beside Natural Earth's. They are not drawn:
// scripts/overlay-check.mjs lays them over Natural Earth and over the coordinate table, and fails where they part.
//   1. download each country's simplified ADM0 file and its metadata (no key, no cost):
//      https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<A3>/ADM0/geoBoundaries-<A3>-ADM0_simplified.geojson
//      https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/<A3>/ADM0/geoBoundaries-<A3>-ADM0-metaData.json
//   2. node scripts/build-geoboundaries.mjs <folder>     (run from video/, with the site's node_modules beside it)
// Writes src/map-engine/data/geoboundaries-adm0.json. Licences are per country (kept in the file's `sources`).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.resolve("../package.json"));
const { topology } = require("topojson-server");
const { presimplify, simplify, quantile } = require("topojson-simplify");

export const GB_COUNTRIES = ["IRN", "IRQ", "TUR", "ARM", "AZE", "TKM", "AFG", "PAK", "OMN", "ARE", "SAU", "QAT", "BHR", "KWT"];
const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/build-geoboundaries.mjs <folder of downloads>");
  process.exit(2);
}
const objects = {};
const sources = {};
for (const a3 of GB_COUNTRIES) {
  const g = JSON.parse(fs.readFileSync(path.join(dir, `${a3}.geojson`), "utf8"));
  const m = JSON.parse(fs.readFileSync(path.join(dir, `${a3}.meta.json`), "utf8"));
  objects[a3] = { type: "FeatureCollection", features: g.features.map((x) => ({ type: "Feature", properties: { a3 }, geometry: x.geometry })) };
  sources[a3] = { licence: m.boundaryLicense, source: m.boundarySource, id: m.boundaryID, updated: m.sourceDataUpdateDate ?? null };
}
let topo = topology(objects, 2e5);
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.88));
// back to plain outlines (the weights out), then quantized again: about a hundred metres, far finer than the check needs
const { feature } = require("topojson-client");
const { geoArea } = require("d3-geo");
// geoBoundaries winds its rings counter-clockwise (RFC 7946); d3 reads a ring on the sphere the other way round, so a
// country would cover the whole earth but itself. Each ring is turned so it encloses less than a hemisphere.
const rewind = (fc) => {
  for (const f of fc.features) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) poly.forEach((ring, i) => {
      const big = geoArea({ type: "Polygon", coordinates: [ring] }) > 2 * Math.PI;
      // the outer ring must enclose the small side, a hole the big one
      if ((i === 0 && big) || (i > 0 && !big)) ring.reverse();
    });
  }
  return fc;
};
topo = topology(Object.fromEntries(GB_COUNTRIES.map((a3) => [a3, rewind(feature(topo, topo.objects[a3]))])), 1e5);
topo.sources = { dataset: "geoBoundaries gbOpen ADM0 (simplified), https://www.geoboundaries.org (Runfola et al. 2020, PLOS ONE 15(4): e0231866)", countries: sources };
const out = path.resolve("src/map-engine/data/geoboundaries-adm0.json");
fs.writeFileSync(out, JSON.stringify(topo));
console.log(out, `${Math.round(fs.statSync(out).size / 1024)} KB`);
