// The map's projection (owner, 3 Dec 2026: «نقشه‌ها دقیق: geoBoundaries + Natural Earth، تصویر LCC»).
//
// The globe and every dive stay orthographic (one continuous move from space to a strait). A regional map table,
// though, is drawn in Lambert Conformal Conic: angles and shapes are true (conformal), and the scale error is
// smallest between its two standard parallels, which are set round the look's own latitude. Between a span of 60°
// (still a globe-like view) and 35° (a region) the picture blends from orthographic to LCC, so a dive never jumps.
// At a span of 60° and wider the blend is exactly 0: the old orthographic picture, pixel for pixel.
//
// The raw projection works in the orthographic projection's rotated coordinates (so d3's clipAngle(90) still hides
// the far side of the earth), turns them back to true longitude and latitude, and takes LCC there.
import { geoConicConformalRaw, geoOrthographicRaw, geoRotation } from "d3-geo";

export const LCC_FROM = 60;
export const LCC_FULL = 35;
const RAD = Math.PI / 180;

/** How much of the picture is LCC at this span: 0 at 60° and wider, 1 at 35° and closer, smooth between. */
export function lccWeight(span: number): number {
  const u = Math.max(0, Math.min(1, (LCC_FROM - span) / (LCC_FROM - LCC_FULL)));
  return u * u * (3 - 2 * u);
}

/**
 * The two standard parallels for a look: a sixth of the span above and below its centre (degrees). A conic needs
 * them on one side of the equator: a look across the equator falls back to 5°/10° on its own side.
 */
export function lccParallels(lat: number, span: number): [number, number] {
  const d = Math.max(1, Math.min(12, span / 6));
  let a = lat - d;
  let b = lat + d;
  if (a * b <= 0 || Math.abs(a + b) < 2) {
    const s = lat >= 0 ? 1 : -1;
    a = 5 * s;
    b = 10 * s;
  }
  return [a, b];
}

type Raw = ((x: number, y: number) => [number, number]) & { invert?: (x: number, y: number) => [number, number] | null };

/**
 * The blended raw projection for a look (lon, lat, roll in degrees) and a weight w (0 orthographic … 1 LCC). Input:
 * rotated coordinates in radians (d3 rotates first). Output: raw x, y (unit sphere), y up, centre at 0, 0.
 */
export function blendRaw(lon: number, lat: number, roll: number, w: number): Raw {
  const rot = geoRotation([-lon, -lat, roll]);
  const [p0, p1] = lccParallels(lat, 60 - 25 * w);
  const lcc = geoConicConformalRaw(p0 * RAD, p1 * RAD) as unknown as (x: number, y: number) => [number, number];
  const phiC = lat * RAD;
  const o = lcc(0, phiC);
  // the LCC's scale at the centre, so a small step reads the same length in both pictures
  const e = 1e-5;
  const q = lcc(0, phiC + e);
  const k = Math.hypot(q[0] - o[0], q[1] - o[1]) / e || 1;
  // d3's third rotation (roll) turns the orthographic picture; the LCC (north up) is turned the same way
  const cr = Math.cos(roll * RAD);
  const sr = Math.sin(roll * RAD);
  const ortho = geoOrthographicRaw as unknown as (x: number, y: number) => [number, number];
  const raw: Raw = (x, y) => {
    const a = ortho(x, y);
    if (w <= 0) return a;
    const t = rot.invert([x / RAD, y / RAD]) as [number, number];
    let dl = (t[0] - lon) * RAD;
    while (dl > Math.PI) dl -= 2 * Math.PI;
    while (dl < -Math.PI) dl += 2 * Math.PI;
    const l = lcc(dl, t[1] * RAD);
    const lx = (l[0] - o[0]) / k;
    const ly = (l[1] - o[1]) / k;
    // the same turn d3's gamma gives the orthographic picture (checked in tests/tenten.test.mjs)
    const bx = lx * cr - ly * sr;
    const by = lx * sr + ly * cr;
    return [a[0] + (bx - a[0]) * w, a[1] + (by - a[1]) * w];
  };
  // no closed form: Newton's method from the orthographic answer (a few steps reach 1e-9)
  raw.invert = (x, y) => {
    const oi = (geoOrthographicRaw as unknown as { invert: (x: number, y: number) => [number, number] }).invert;
    if (Math.hypot(x, y) > 1) return null;
    let g = oi(x, y);
    if (w <= 0) return g;
    for (let i = 0; i < 12; i += 1) {
      const f0 = raw(g[0], g[1]);
      const dx = f0[0] - x;
      const dy = f0[1] - y;
      if (Math.hypot(dx, dy) < 1e-11) break;
      const h = 1e-7;
      const fl = raw(g[0] + h, g[1]);
      const fp = raw(g[0], g[1] + h);
      const a11 = (fl[0] - f0[0]) / h;
      const a21 = (fl[1] - f0[1]) / h;
      const a12 = (fp[0] - f0[0]) / h;
      const a22 = (fp[1] - f0[1]) / h;
      const det = a11 * a22 - a12 * a21;
      if (!det) break;
      g = [g[0] - (a22 * dx - a12 * dy) / det, g[1] - (-a21 * dx + a11 * dy) / det];
    }
    return g;
  };
  return raw;
}
