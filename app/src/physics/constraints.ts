/**
 * CoilStellaration's engineering metrics: coil curvature, coil-to-coil and coil-to-plasma
 * minimum distances (coilstellaration c60811b, metrics_utils_v2.py lines 112–135, 189–194;
 * normalization in types.py `Metrics`, lines 597–635; reduction to the benchmark's four
 * scalars in data_utils.py `metrics_to_requirement_metrics`, lines 601–618).
 *
 * - Curvature: DESC 0.17.1 `curvature` of a curve (desc/compute/_curve.py, `_curvature`):
 *   κ = |x' × x''| / |x'|³, signed by convexity: + when the curve bends toward its centre
 *   (the constant Fourier terms (X₀, Y₀, Z₀) for a FourierXYZ coil), − when it bends away.
 *   Evaluated on LinearGrid(N=200): s_k = 2πk/401. Normalized: κ·a (a = minor radius).
 * - Coil to coil: for each coil, the smallest point-to-point distance to any *other* coil,
 *   both sampled at the same 401 points (DESC `CoilSetMinDistance`). Normalized: d/a.
 * - Coil to plasma: for each coil, the smallest point-to-point distance between its 401 points
 *   and the plasma boundary sampled on LinearGrid(M=80, N=80, NFP, sym=False) copied to every
 *   field period (DESC `PlasmaCoilSetMinDistance`). Normalized: d/a.
 * Pure numerics: no React, no DOM.
 */

import { CoilsetData, ExpandedCoil } from "./coilset";
import { FourierXYZ } from "./fourierCurve";
import { Vector3, vec3 } from "./vector3";

/** Value and first two derivatives of a DESC-layout series at s. */
export function seriesDerivatives(coeffs: readonly number[], s: number): [number, number, number] {
  const N = (coeffs.length - 1) / 2;
  let v = 0, d1 = 0, d2 = 0;
  for (let i = 0; i < coeffs.length; i++) {
    const n = i - N, c = coeffs[i];
    if (n < 0) {
      const m = -n, sn = Math.sin(m * s), cs = Math.cos(m * s);
      v += c * sn;
      d1 += c * m * cs;
      d2 -= c * m * m * sn;
    } else {
      const sn = Math.sin(n * s), cs = Math.cos(n * s);
      v += c * cs;
      d1 -= c * n * sn;
      d2 -= c * n * n * cs;
    }
  }
  return [v, d1, d2];
}

export interface CurvaturePoint {
  /** Signed curvature [1/m]: + bends toward the coil's centre (convex), − away (concave). */
  kappa: number;
  position: Vector3;
  /** Unit vector from the point toward the centre of the osculating circle. */
  normal: Vector3;
  /** Unit tangent. */
  tangent: Vector3;
}

/** DESC's signed curvature of a FourierXYZ coil at parameter s. */
export function curvatureAt(c: FourierXYZ, s: number): CurvaturePoint {
  const [x, x1, x2] = seriesDerivatives(c.x, s);
  const [y, y1, y2] = seriesDerivatives(c.y, s);
  const [z, z1, z2] = seriesDerivatives(c.z, s);
  const speed = Math.hypot(x1, y1, z1);
  const cx = y1 * z2 - z1 * y2, cy = z1 * x2 - x1 * z2, cz = x1 * y2 - y1 * x2;
  const kappa = Math.hypot(cx, cy, cz) / speed ** 3;
  const tx = x1 / speed, ty = y1 / speed, tz = z1 / speed;
  // Frenet normal: the part of x'' perpendicular to the tangent.
  const along = x2 * tx + y2 * ty + z2 * tz;
  let nx = x2 - along * tx, ny = y2 - along * ty, nz = z2 - along * tz;
  const nn = Math.hypot(nx, ny, nz) || 1;
  nx /= nn;
  ny /= nn;
  nz /= nn;
  const Nc = (c.x.length - 1) / 2;
  const toCentre = (c.x[Nc] - x) * nx + (c.y[Nc] - y) * ny + (c.z[Nc] - z) * nz;
  return { kappa: kappa * Math.sign(toCentre), position: vec3(x, y, z), normal: vec3(nx, ny, nz), tangent: vec3(tx, ty, tz) };
}

/** CoilStellaration's coil evaluation grid: s_k = 2πk/401. */
export const COIL_EVAL_POINTS = 401;

/** Signed curvature of every stored coil at s_k = 2πk/n [1/m]: [coil][k]. */
export function coilCurvatures(cs: CoilsetData, n = COIL_EVAL_POINTS): number[][] {
  return cs.coil_x_n.map((_, i) => {
    const c = { x: cs.coil_x_n[i], y: cs.coil_y_n[i], z: cs.coil_z_n[i] };
    return Array.from({ length: n }, (_, k) => curvatureAt(c, (2 * Math.PI * k) / n).kappa);
  });
}

/** Largest |κ| over all stored coils (mirrored and rotated copies are congruent). */
export function maxAbsCurvature(curvatures: readonly (readonly number[])[]): number {
  let m = 0;
  for (const row of curvatures) for (const k of row) m = Math.max(m, Math.abs(k));
  return m;
}

export interface ClosestPair {
  /** Smallest distance [m]. */
  distance: number;
  /** The point on the measured coil. */
  from: Vector3;
  /** The closest point on the other object. */
  to: Vector3;
  /** Index of the other coil (coil-to-coil only, −1 otherwise). */
  other: number;
}

function flatten(points: readonly Vector3[]): Float64Array {
  const f = new Float64Array(points.length * 3);
  points.forEach((p, k) => f.set([p.x, p.y, p.z], 3 * k));
  return f;
}

/** Brute-force smallest point-to-point distance from `src` to the points in `tgt`. */
function closest(src: Float64Array, tgt: Float64Array, skip: (j: number) => boolean = () => false): { d2: number; i: number; j: number } {
  let best = Infinity, bi = 0, bj = 0;
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    for (let j = 0; j < tgt.length; j += 3) {
      const dx = tgt[j] - x, dy = tgt[j + 1] - y, dz = tgt[j + 2] - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best && !skip(j / 3)) {
        best = d2;
        bi = i / 3;
        bj = j / 3;
      }
    }
  }
  return { d2: best, i: bi, j: bj };
}

/**
 * Brute force (reference for the tests): for each coil of one field period's block (the first
 * `perPeriod` coils of the expanded coilset, all sampled with the same n points), the closest
 * point on any other coil. The other periods are rotated copies, so their values repeat (as
 * DESC's tiling does).
 */
export function coilToCoilMinBrute(coils: readonly ExpandedCoil[], perPeriod: number): ClosestPair[] {
  const n = coils[0].points.length;
  const all = flatten(coils.flatMap((c) => c.points));
  return coils.slice(0, perPeriod).map((c, k) => {
    const r = closest(flatten(c.points), all, (j) => Math.floor(j / n) === k);
    const other = Math.floor(r.j / n);
    return { distance: Math.sqrt(r.d2), from: c.points[r.i], to: coils[other].points[r.j % n], other };
  });
}

/** Brute force (reference for the tests): for each of the first `perPeriod` coils, the closest boundary point. */
export function coilToPlasmaMinBrute(coils: readonly ExpandedCoil[], perPeriod: number, plasma: readonly Vector3[]): ClosestPair[] {
  const tgt = flatten(plasma);
  return coils.slice(0, perPeriod).map((c) => {
    const r = closest(flatten(c.points), tgt);
    return { distance: Math.sqrt(r.d2), from: c.points[r.i], to: plasma[r.j], other: -1 };
  });
}

/** Groups of point indices, each enclosed by a sphere (centre, radius). */
interface Patches {
  pts: Float64Array;
  index: number[][];
  centre: Float64Array;
  radius: Float64Array;
  /** Optional owner of each patch (the coil it belongs to). */
  owner?: number[];
}

function makePatches(pts: Float64Array, index: number[][], owner?: number[]): Patches {
  const centre = new Float64Array(index.length * 3), radius = new Float64Array(index.length);
  index.forEach((ids, p) => {
    let x = 0, y = 0, z = 0;
    for (const i of ids) {
      x += pts[3 * i];
      y += pts[3 * i + 1];
      z += pts[3 * i + 2];
    }
    x /= ids.length;
    y /= ids.length;
    z /= ids.length;
    let r = 0;
    for (const i of ids) r = Math.max(r, Math.hypot(pts[3 * i] - x, pts[3 * i + 1] - y, pts[3 * i + 2] - z));
    centre.set([x, y, z], 3 * p);
    radius[p] = r;
  });
  return { pts, index, centre, radius, owner };
}

/** Consecutive runs of `size` indices from `start` to `start + n − 1`. */
const runs = (start: number, n: number, size: number) =>
  Array.from({ length: Math.ceil(n / size) }, (_, a) => Array.from({ length: Math.min(size, n - a * size) }, (_, k) => start + a * size + k));

/**
 * Exact smallest point-to-point distance from patch set `a` (one coil) to patch set `b`, with
 * the method of CoilStellaration's min_distance_utils.py: by the triangle inequality no two
 * points of patches p, q are closer than |c_p − c_q| − r_p − r_q, so patch pairs are visited
 * in order of that lower bound and the search stops once it exceeds the best distance found.
 * Same result as the brute force (tested).
 */
function closestPatches(a: Patches, b: Patches, skipOwner = -1): { d: number; i: number; j: number } {
  const pairs: { lb: number; p: number; q: number }[] = [];
  let upper = Infinity;
  for (let p = 0; p < a.index.length; p++) {
    for (let q = 0; q < b.index.length; q++) {
      if (b.owner && b.owner[q] === skipOwner) continue;
      const c = Math.hypot(a.centre[3 * p] - b.centre[3 * q], a.centre[3 * p + 1] - b.centre[3 * q + 1], a.centre[3 * p + 2] - b.centre[3 * q + 2]);
      const lb = c - a.radius[p] - b.radius[q];
      upper = Math.min(upper, c + a.radius[p] + b.radius[q]);
      pairs.push({ lb, p, q });
    }
  }
  const todo = pairs.filter((x) => x.lb <= upper).sort((x, y) => x.lb - y.lb);
  let d2 = Infinity, bi = 0, bj = 0;
  for (const { lb, p, q } of todo) {
    if (lb > 0 && lb * lb > d2 * (1 + 1e-9)) break;
    for (const i of a.index[p]) {
      const x = a.pts[3 * i], y = a.pts[3 * i + 1], z = a.pts[3 * i + 2];
      for (const j of b.index[q]) {
        const dx = b.pts[3 * j] - x, dy = b.pts[3 * j + 1] - y, dz = b.pts[3 * j + 2] - z;
        const e = dx * dx + dy * dy + dz * dz;
        if (e < d2) {
          d2 = e;
          bi = i;
          bj = j;
        }
      }
    }
  }
  return { d: Math.sqrt(d2), i: bi, j: bj };
}

/** Points per coil patch (CoilStellaration uses 16). */
const COIL_PATCH = 16;

/**
 * For each coil of one field period's block (the first `perPeriod` coils of the expanded
 * coilset, all sampled with the same n points), the closest point on any other coil, as DESC
 * `CoilSetMinDistance` computes it (point to point). The other periods are rotated copies,
 * so their values repeat. Same result as the brute force (tested), much faster.
 */
export function coilToCoilMin(coils: readonly ExpandedCoil[], perPeriod: number): ClosestPair[] {
  const n = coils[0].points.length;
  const pts = flatten(coils.flatMap((c) => c.points));
  const index = coils.flatMap((_, k) => runs(k * n, n, COIL_PATCH));
  const all = makePatches(pts, index, index.map((ids) => Math.floor(ids[0] / n)));
  return coils.slice(0, perPeriod).map((_, k) => {
    const own = makePatches(pts, runs(k * n, n, COIL_PATCH));
    const r = closestPatches(own, all, k);
    const other = Math.floor(r.j / n);
    return { distance: r.d, from: coils[k].points[r.i - k * n], to: coils[other].points[r.j % n], other };
  });
}

/** The plasma boundary sampled for distances: nPhi toroidal × nTheta poloidal points, θ fastest (k = i·nTheta + j). */
export interface SampledBoundary {
  points: Vector3[];
  nTheta: number;
  nPhi: number;
}

const surfacePatchCache = new WeakMap<SampledBoundary, Patches>();
/** Boundary tiles of 9 θ × 7 φ points (CoilStellaration's tile is 7 ζ × 9 θ). */
function surfacePatches(b: SampledBoundary): Patches {
  let p = surfacePatchCache.get(b);
  if (!p) {
    const index: number[][] = [];
    for (const rows of runs(0, b.nPhi, 7)) {
      for (const cols of runs(0, b.nTheta, 9)) index.push(rows.flatMap((i) => cols.map((j) => i * b.nTheta + j)));
    }
    p = makePatches(flatten(b.points), index);
    surfacePatchCache.set(b, p);
  }
  return p;
}

/**
 * For each of the first `perPeriod` coils, the closest point of the sampled boundary
 * (DESC `PlasmaCoilSetMinDistance`, point to point). Same result as the brute force (tested).
 */
export function coilToPlasmaMin(coils: readonly ExpandedCoil[], perPeriod: number, plasma: SampledBoundary): ClosestPair[] {
  const surf = surfacePatches(plasma);
  return coils.slice(0, perPeriod).map((c) => {
    const r = closestPatches(makePatches(flatten(c.points), runs(0, c.points.length, COIL_PATCH)), surf);
    return { distance: r.d, from: c.points[r.i], to: plasma.points[r.j], other: -1 };
  });
}
