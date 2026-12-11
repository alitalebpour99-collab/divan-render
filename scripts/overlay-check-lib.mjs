// The map's accuracy check (owner, 3 Dec 2026: «نقشه‌ها دقیق: geoBoundaries + Natural Earth، LCC، جدول مختصات، چک هم‌پوشانی»).
// Two independent outlines are laid over each other and over every coordinate the Reels use:
//   1. the coordinate table: every place of the gazetteer (PLACES_FA, SEA_PLACES_FA) and every mark of a Reel with a
//      point, with the country (or sea) it falls in on Natural Earth 1:50m AND on geoBoundaries ADM0; a place the two
//      put in different countries, farther than COAST_KM from either outline, fails;
//   2. the outline overlay: geoBoundaries' outline of each country, sampled every few km, against Natural Earth's;
//      the 95th percentile of the gap must stay under P95_KM (a border drawn in the wrong place fails here);
//   3. the overlay on the screen: the same gap in pixels on the regional LCC map table (projection.ts), so the worst
//      shift is known in the units the viewer sees.
import { geoArea, geoContains, geoDistance, geoInterpolate } from "d3-geo";
import { feature } from "topojson-client";
import gbTopo from "../src/map-engine/data/geoboundaries-adm0.json" with { type: "json" };
import { worldFor } from "../src/map-engine/world.ts";
import { PLACES_FA, SEA_PLACES_FA } from "../src/map-engine/names.ts";
import { makeView } from "../src/map-engine/MapStage.tsx";
import { DIVAN } from "../src/map-engine/theme.ts";
import { lccWeight } from "../src/map-engine/projection.ts";

export const EARTH_KM = 6371.0088;
/** a coastal place may sit on the water in one outline and on land in the other within this distance */
export const COAST_KM = 12;
/** the outlines must agree within this, at the 95th percentile (1:50m generalisation is about 5–10 km) */
export const P95_KM = 15;
/** a coast may differ more: Natural Earth 1:50m smooths deltas, tidal creeks and reclaimed land (about 1 mm at 1:50m = 50 km wide strokes) */
export const COAST_P95_KM = 25;
const STEP_KM = 8;

export const GB = Object.fromEntries(Object.keys(gbTopo.objects).map((a3) => [a3, feature(gbTopo, gbTopo.objects[a3])]));
export const GB_SOURCES = gbTopo.sources;

const rings = (g) => (g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : []);
const geomsOf = (fc) => (fc.type === "FeatureCollection" ? fc.features.map((f) => f.geometry) : [fc.geometry ?? fc]);

function neIn(lon, lat) {
  for (const c of worldFor(0).countries) if (c.a3 && geoContains(c.geo, [lon, lat])) return c.a3;
  return null;
}
function gbIn(lon, lat) {
  for (const [a3, fc] of Object.entries(GB)) if (fc.features.some((f) => geoContains(f, [lon, lat]))) return a3;
  return null;
}
/** km from a point to the nearest vertex-segment of an outline (densified, so vertices are within a few km) */
function kmToOutline(p, pts) {
  let best = Infinity;
  for (const q of pts) {
    const d = geoDistance(p, q);
    if (d < best) best = d;
  }
  return best * EARTH_KM;
}
function densify(ring, stepKm) {
  const out = [];
  for (let i = 0; i + 1 < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[i + 1];
    const d = geoDistance(a, b) * EARTH_KM;
    const n = Math.max(1, Math.ceil(d / stepKm));
    const at = geoInterpolate(a, b);
    for (let k = 0; k < n; k += 1) out.push(at(k / n));
  }
  return out;
}
const outlineOf = (geoms, stepKm) => geoms.flatMap((g) => rings(g).flatMap((r) => densify(r, stepKm)));
const NE_OUTLINE = new Map();
const neOutline = (a3) => {
  if (!NE_OUTLINE.has(a3)) {
    const c = worldFor(0).byA3.get(a3);
    NE_OUTLINE.set(a3, c ? outlineOf([c.geo.geometry], 3) : []);
  }
  return NE_OUTLINE.get(a3);
};
const GB_OUTLINE = new Map();
const gbOutline = (a3) => {
  if (!GB_OUTLINE.has(a3)) GB_OUTLINE.set(a3, GB[a3] ? outlineOf(geomsOf(GB[a3]), 3) : []);
  return GB_OUTLINE.get(a3);
};
/** km from a point to the nearest outline of any country checked (both datasets) */
function kmToAnyOutline(p, which) {
  let best = Infinity;
  for (const a3 of Object.keys(GB)) {
    const pts = which === "ne" ? neOutline(a3) : gbOutline(a3);
    // a cheap box test first: outlines farther than 6° are skipped
    if (!pts.length) continue;
    best = Math.min(best, kmToOutline(p, pts.filter((q) => Math.abs(q[0] - p[0]) < 6 && Math.abs(q[1] - p[1]) < 6)));
  }
  return best;
}
/** inside the area geoBoundaries covers (Iran and its neighbours): elsewhere only Natural Earth speaks */
const inCover = (lon, lat) => lon >= 24 && lon <= 78 && lat >= 11 && lat <= 44;

/** One row of the coordinate table. */
export function placeRow(id, t, lon, lat, kind = "place") {
  const ne = neIn(lon, lat);
  const covered = inCover(lon, lat);
  const gb = covered ? gbIn(lon, lat) : undefined;
  let ok = true;
  let note = covered ? "both outlines agree" : "outside geoBoundaries' area: Natural Earth only";
  if (covered && ne && !GB[ne] && gb === null) note = `${ne} is not in the geoBoundaries set: Natural Earth only`;
  else if (covered && ne !== gb) {
    // one of the two outlines may simply not reach a coastal point; a place farther than COAST_KM is a real disagreement
    const near = Math.min(kmToAnyOutline([lon, lat], "ne"), kmToAnyOutline([lon, lat], "gb"));
    if (near <= COAST_KM) note = `coast: ${near.toFixed(1)} km from an outline`;
    else {
      ok = false;
      note = `Natural Earth says ${ne ?? "sea"}, geoBoundaries ${gb ?? "sea"}, ${near.toFixed(0)} km from any outline`;
    }
  }
  return { id, t, kind, lon: +lon.toFixed(4), lat: +lat.toFixed(4), ne: ne ?? "sea", gb: gb === undefined ? "—" : gb ?? "sea", ok, note };
}

/** The gazetteer's rows. */
export function gazetteerRows() {
  return [
    ...Object.entries(PLACES_FA).map(([id, p]) => placeRow(id, p.t, p.lon, p.lat, "place")),
    ...Object.entries(SEA_PLACES_FA).map(([id, p]) => placeRow(id, p.t, p.lon, p.lat, p.kind)),
  ];
}

/** The rows of a Reel's marks that stand on one point (things, discs, callouts, pins, flags, labels). */
export function reelRows(content) {
  const out = [];
  content.beats.forEach((b, bi) => {
    const marks = b.kind === "hook" || b.kind === "map" ? (b.marks ?? []) : b.kind === "demand" || b.kind === "road" ? (b.marks ?? []) : [];
    marks.forEach((m, mi) => {
      const id = `beat${bi}.mark${mi}`;
      if (m.kind === "object") out.push(placeRow(id, `${m.id}${m.count ? ` ×${m.count}` : ""}`, m.lon, m.lat, "object"));
      else if (m.kind === "marker") out.push(placeRow(id, `disc ${m.n}${m.sea ? " (sea)" : ""}`, m.lon, m.lat, "marker"));
      else if (m.kind === "callout") out.push(placeRow(id, m.bold, m.lon, m.lat, "callout"));
      else if (m.kind === "label") out.push(placeRow(id, m.t, m.lon, m.lat, "label"));
      else if (m.kind === "flag") out.push(placeRow(id, m.a3, m.lon, m.lat, "flag"));
      else if (m.kind === "pins") m.points.forEach((p, pi) => out.push(placeRow(`${id}.${pi}`, "pin", p.lon, p.lat, "pin")));
    });
  });
  // a disc of an event at sea must be on the water in both outlines
  for (const r of out) if (r.kind === "marker" && r.t.endsWith("(sea)") && (r.ne !== "sea" || (r.gb !== "sea" && r.gb !== "—"))) Object.assign(r, { ok: false, note: `a sea event's disc on land (${r.ne}/${r.gb})` });
  return out;
}

/** outer rings only (a lake is a hole, not a border), and not the islets under ~25 km² that the 1:50m map leaves out */
const outerRings = (geoms) =>
  geoms.flatMap((g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []))
    .map((poly) => poly[0])
    .filter((r) => geoArea({ type: "Polygon", coordinates: [r] }) * EARTH_KM * EARTH_KM >= 25);
/** a sample of one country's outline within 3 km of a neighbour's (geoBoundaries) is on a land border; the rest is coast */
function onLandBorder(a3, p) {
  for (const b of Object.keys(GB)) {
    if (b === a3) continue;
    const pts = gbOutline(b);
    for (const q of pts) if (Math.abs(q[0] - p[0]) < 0.05 && Math.abs(q[1] - p[1]) < 0.05 && geoDistance(p, q) * EARTH_KM < 3) return true;
  }
  return false;
}
/**
 * Coasts where the two outlines are known to part by more than COAST_P95_KM, for a reason that is not an error of
 * either (where the gaps cluster, found on 3 Dec 2026 by binning the samples over 15 km by degree square): reported as a warning (⚠), not a failure. Land borders are never excused.
 */
export const KNOWN_COASTS = {
  AZE: "Caspian shore and Kura delta: the sea's level has moved, and the two outlines draw the shore at different dates",
  PAK: "Indus delta: tidal creeks that the 1:50m map smooths into one line",
  BHR: "Bahrain's reclaimed land, built after the 1:50m coast was drawn",
};
/** a land border needs this many samples before its percentile means anything (Bahrain's 4 are its causeway) */
const MIN_BORDER = 20;
const pct = (xs, u) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(u * xs.length))] : NaN);

/**
 * The outline overlay: geoBoundaries' outer rings sampled every STEP_KM, the gap to Natural Earth's outline of the same
 * country, split into land borders (where a border drawn in the wrong place would show, limit P95_KM) and coasts (where
 * the 1:50m generalisation of deltas, creeks and reclaimed land differs, limit COAST_P95_KM).
 */
export function outlineGaps(countries = Object.keys(GB)) {
  return countries.map((a3) => {
    const ne = neOutline(a3);
    const samples = outerRings(geomsOf(GB[a3])).flatMap((r) => densify(r, STEP_KM));
    const border = [];
    const coast = [];
    for (const p of samples) {
      const d = kmToOutline(p, ne.filter((q) => Math.abs(q[0] - p[0]) < 1.5 && Math.abs(q[1] - p[1]) < 1.5));
      // islands geoBoundaries keeps and the 1:50m map drops are not a border error: farther than 30 km is not compared
      if (!Number.isFinite(d) || d >= 30) continue;
      (onLandBorder(a3, p) ? border : coast).push(d);
    }
    border.sort((a, b) => a - b);
    coast.sort((a, b) => a - b);
    const all = [...border, ...coast].sort((a, b) => a - b);
    const r2 = (x) => (Number.isFinite(x) ? +x.toFixed(2) : null);
    const okBorder = border.length < MIN_BORDER || pct(border, 0.95) <= P95_KM;
    const coastOver = coast.length > 0 && pct(coast, 0.95) > COAST_P95_KM;
    const warn = coastOver && KNOWN_COASTS[a3] ? KNOWN_COASTS[a3] : null;
    return {
      a3,
      samples: samples.length,
      compared: all.length,
      p50: r2(pct(all, 0.5)),
      p95: r2(pct(all, 0.95)),
      max: r2(pct(all, 1)),
      border: { n: border.length, p95: r2(pct(border, 0.95)) },
      coast: { n: coast.length, p95: r2(pct(coast, 0.95)) },
      ok: all.length > 0 && okBorder && (!coastOver || !!warn),
      warn,
    };
  });
}

/** The same gap on the screen: kilometres to pixels on a map table (LCC) of this look. */
export function pxPerKm(look) {
  const v = makeView(look, { x: 0, y: 0, w: 1080, h: 1920 }, DIVAN, 0, "ov");
  const a = v.at(look.lon, look.lat);
  const b = v.at(look.lon + 0.1, look.lat);
  return { px_per_km: Math.hypot(b[0] - a[0], b[1] - a[1]) / ((geoDistance([look.lon, look.lat], [look.lon + 0.1, look.lat]) * EARTH_KM) || 1), lcc: lccWeight(look.span) };
}
