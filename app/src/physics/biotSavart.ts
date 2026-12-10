/**
 * Biot–Savart forward operator for filamentary (infinitely thin) wires.
 *
 *   B(x) = μ0 I / 4π ∮ dℓ × (x − r) / |x − r|³
 *
 * Input → Function → Output:
 *   (filament geometry, current, evaluation points)  →  biotSavart  →  B at each point [T]
 *
 * The filament is piecewise linear. Two discretisations of the line integral are offered:
 *
 * - "segment" (default): the exact closed-form field of each straight segment
 *   (Hanson & Hirshman, Phys. Plasmas 9, 4410 (2002)), summed over segments. For a
 *   piecewise-linear wire this is exact up to floating-point rounding; the only
 *   approximation is representing a smooth curve by straight pieces. This is the same
 *   formula as DESC's `biot_savart_hh` (used there for spline coils).
 *
 * - "midpoint": the textbook Riemann sum, dℓ evaluated at the midpoint of `subdivisions`
 *   equal sub-pieces of every segment. Error is O(h²) in the sub-piece length h but grows
 *   rapidly when an evaluation point is closer to the wire than ~h. DESC's
 *   `biot_savart_quad` (used for FourierXYZCoil, the CoilStellaration representation) is
 *   this kind of direct quadrature, applied to the smooth Fourier curve and its exact
 *   tangent rather than to straight segments.
 *
 * Singularities: an ideal filament's field diverges as 1/d. Points lying exactly on the
 * wire, or closer than `minDistance`, get NaN components instead of ±Infinity or a
 * meaningless huge number. Callers must handle NaN explicitly.
 */

import { MU0_OVER_4PI } from "./constants";
import { Filament, Segments, distanceToFilament, filamentSegments } from "./filament";
import { Vector3, packPoints, unpackPoints } from "./vector3";

export type BiotSavartMethod = "segment" | "midpoint";

export interface BiotSavartOptions {
  method?: BiotSavartMethod;
  /** Sub-pieces per straight segment for the "midpoint" method. */
  subdivisions?: number;
  /**
   * Points closer than this to the filament [m] return NaN. Default 0: only points on the
   * wire itself (where the field is genuinely infinite) return NaN.
   */
  minDistance?: number;
}

/** Relative tolerance used to decide that a point lies on a segment. */
const ON_WIRE_RTOL = 1e-12;

/**
 * Accumulate into `out` the field of straight segments, exact per segment.
 *
 * For a segment a→b with d = b − a, L = |d|, Ri = x − a, Rf = x − b:
 *   B = μ0 I / 4π · 2 (|Ri| + |Rf|) / (|Ri| |Rf| ((|Ri| + |Rf|)² − L²)) · (d × Ri)
 *
 * (|Ri|+|Rf|)² − L² = (|Ri|+|Rf|−L)(|Ri|+|Rf|+L). The factor gap = |Ri|+|Rf|−L tends to
 * zero near the segment and computing it naively loses up to ~log10(L/ρ²·L) digits
 * (a 4e-5 relative error was measured 1 µm from a 1 m segment). We instead split it as
 *   gap = (|Ri| − t) + (|Rf| − (L − t)),   t = Ri·d/L (projection onto the segment),
 * and evaluate each term u ↦ √(u² + ρ²) − u as ρ²/(√(u²+ρ²) + u) when u > 0, with
 * ρ² = |d × Ri|²/L² taken from the cross product. Every operation is then free of
 * catastrophic cancellation.
 */
function stableGap(u: number, r: number, rho2: number): number {
  return u > 0 ? rho2 / (r + u) : r - u;
}

function accumulateSegmentExact(
  seg: Segments,
  current: number,
  points: Float64Array,
  out: Float64Array,
): void {
  const { start, end, count } = seg;
  const nPts = points.length / 3;
  const pref = 2 * MU0_OVER_4PI * current;
  for (let s = 0; s < count; s++) {
    const ax = start[3 * s], ay = start[3 * s + 1], az = start[3 * s + 2];
    const dx = end[3 * s] - ax, dy = end[3 * s + 1] - ay, dz = end[3 * s + 2] - az;
    const L = Math.hypot(dx, dy, dz);
    if (L === 0) continue; // degenerate segment carries no dℓ
    for (let i = 0; i < nPts; i++) {
      const rix = points[3 * i] - ax, riy = points[3 * i + 1] - ay, riz = points[3 * i + 2] - az;
      // sqrt of a sum of squares rather than Math.hypot: much faster in V8, and coordinates
      // here are O(1e-6 … 1e4) m, far from overflow/underflow.
      const ri = Math.sqrt(rix * rix + riy * riy + riz * riz);
      const rfx = rix - dx, rfy = riy - dy, rfz = riz - dz;
      const rf = Math.sqrt(rfx * rfx + rfy * rfy + rfz * rfz);
      // c = d × Ri
      const cx = dy * riz - dz * riy;
      const cy = dz * rix - dx * riz;
      const cz = dx * riy - dy * rix;
      const t = (rix * dx + riy * dy + riz * dz) / L;
      const rho2 = (cx * cx + cy * cy + cz * cz) / (L * L);
      // ≥ 0 by the triangle inequality, = 0 exactly on the segment
      const gap = stableGap(t, ri, rho2) + stableGap(L - t, rf, rho2);
      if (ri === 0 || rf === 0 || gap <= ON_WIRE_RTOL * L) {
        out[3 * i] = out[3 * i + 1] = out[3 * i + 2] = NaN;
        continue;
      }
      const sum = ri + rf;
      const f = (pref * sum) / (ri * rf * gap * (sum + L));
      out[3 * i] += f * cx;
      out[3 * i + 1] += f * cy;
      out[3 * i + 2] += f * cz;
    }
  }
}

/** Accumulate into `out` the midpoint-rule quadrature of the Biot–Savart integral. */
function accumulateMidpoint(
  seg: Segments,
  current: number,
  points: Float64Array,
  out: Float64Array,
  subdivisions: number,
): void {
  const { start, end, count } = seg;
  const nPts = points.length / 3;
  const k = Math.max(1, Math.floor(subdivisions));
  const pref = MU0_OVER_4PI * current;
  for (let s = 0; s < count; s++) {
    const ax = start[3 * s], ay = start[3 * s + 1], az = start[3 * s + 2];
    const dlx = (end[3 * s] - ax) / k, dly = (end[3 * s + 1] - ay) / k, dlz = (end[3 * s + 2] - az) / k;
    for (let j = 0; j < k; j++) {
      const mx = ax + (j + 0.5) * dlx, my = ay + (j + 0.5) * dly, mz = az + (j + 0.5) * dlz;
      for (let i = 0; i < nPts; i++) {
        const rx = points[3 * i] - mx, ry = points[3 * i + 1] - my, rz = points[3 * i + 2] - mz;
        const r2 = rx * rx + ry * ry + rz * rz;
        if (r2 === 0) {
          out[3 * i] = out[3 * i + 1] = out[3 * i + 2] = NaN;
          continue;
        }
        const f = pref / (r2 * Math.sqrt(r2));
        out[3 * i] += f * (dly * rz - dlz * ry);
        out[3 * i + 1] += f * (dlz * rx - dlx * rz);
        out[3 * i + 2] += f * (dlx * ry - dly * rx);
      }
    }
  }
}

/**
 * Flat-buffer core: B at `points` (flat [x,y,z,...], metres) for one filament with
 * `current` (amperes). Returns a flat buffer of B in tesla.
 */
export function biotSavartFlat(
  filament: Filament,
  current: number,
  points: Float64Array,
  options: BiotSavartOptions = {},
): Float64Array {
  const out = new Float64Array(points.length);
  addBiotSavartFlat(out, filament, current, points, options);
  return out;
}

/** Superposition: add this filament's field into an existing buffer `out`. */
export function addBiotSavartFlat(
  out: Float64Array,
  filament: Filament,
  current: number,
  points: Float64Array,
  options: BiotSavartOptions = {},
): void {
  const { method = "segment", subdivisions = 16, minDistance = 0 } = options;
  const seg = filamentSegments(filament);
  if (method === "segment") accumulateSegmentExact(seg, current, points, out);
  else accumulateMidpoint(seg, current, points, out, subdivisions);
  if (minDistance > 0) {
    const dist = distanceToFilament(seg, points);
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < minDistance) out[3 * i] = out[3 * i + 1] = out[3 * i + 2] = NaN;
    }
  }
}

/** Convenience API on vector objects. */
export function biotSavart(
  filament: Filament,
  current: number,
  evaluationPoints: readonly Vector3[],
  options: BiotSavartOptions = {},
): Vector3[] {
  return unpackPoints(biotSavartFlat(filament, current, packPoints(evaluationPoints), options));
}

export interface CurrentCarryingFilament {
  filament: Filament;
  current: number;
}

/** Field of several filaments: B = Σ_k B_k (superposition, the operator is linear in I). */
export function biotSavartSum(
  coils: readonly CurrentCarryingFilament[],
  evaluationPoints: readonly Vector3[],
  options: BiotSavartOptions = {},
): Vector3[] {
  const pts = packPoints(evaluationPoints);
  const out = new Float64Array(pts.length);
  for (const c of coils) addBiotSavartFlat(out, c.filament, c.current, pts, options);
  return unpackPoints(out);
}
