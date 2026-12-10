/**
 * Field profile along a ray leaving the wire, plus the two physically derived asymptotes
 * used as reference slopes on a log–log plot.
 *
 * - Near a straight piece (d ≪ its length) the wire looks infinite:
 *     |B| ≈ μ0 |I| / (2π d)                                  → slope −1
 * - Far from an open wire (d ≫ its size) it looks like one current element whose
 *   vector length is the chord c = r_last − r_first (Σ dℓ telescopes to the chord):
 *     B ≈ μ0 I / (4π d²) · c × û                             → slope −2
 *   For a closed wire c = 0 and the leading term is the dipole (slope −3).
 *
 * Neither asymptote is fitted: both follow from the inputs.
 */

import { BiotSavartOptions, biotSavartFlat } from "./biotSavart";
import { MU0, MU0_OVER_4PI } from "./constants";
import { Filament, filamentSegments } from "./filament";
import { Vector3, vec3 } from "./vector3";

export interface NearestPoint {
  point: Vector3;
  distance: number;
  /** Index of the segment containing the nearest point. */
  segment: number;
}

/** Closest point of the (polyline) filament to p. */
export function nearestPointOnFilament(f: Filament, p: Vector3): NearestPoint {
  const { start, end, count } = filamentSegments(f);
  let best: NearestPoint = { point: f.points[0], distance: Infinity, segment: 0 };
  for (let s = 0; s < count; s++) {
    const ax = start[3 * s], ay = start[3 * s + 1], az = start[3 * s + 2];
    const dx = end[3 * s] - ax, dy = end[3 * s + 1] - ay, dz = end[3 * s + 2] - az;
    const L2 = dx * dx + dy * dy + dz * dz;
    let t = L2 > 0 ? ((p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const q = vec3(ax + t * dx, ay + t * dy, az + t * dz);
    const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    if (d < best.distance) best = { point: q, distance: d, segment: s };
  }
  return best;
}

/** n logarithmically spaced values from a to b (inclusive), a, b > 0. */
export function logSpace(a: number, b: number, n: number): Float64Array {
  const out = new Float64Array(n);
  const la = Math.log(a), lb = Math.log(b);
  for (let k = 0; k < n; k++) out[k] = Math.exp(la + ((lb - la) * k) / (n - 1));
  return out;
}

/** B_z at anchor + d·direction for each d (direction must be a unit vector). */
export function bzAlongRay(
  f: Filament,
  current: number,
  anchor: Vector3,
  direction: Vector3,
  distances: Float64Array,
  options: BiotSavartOptions = {},
): Float64Array {
  const pts = new Float64Array(distances.length * 3);
  distances.forEach((d, k) => {
    pts[3 * k] = anchor.x + d * direction.x;
    pts[3 * k + 1] = anchor.y + d * direction.y;
    pts[3 * k + 2] = anchor.z + d * direction.z;
  });
  const B = biotSavartFlat(f, current, pts, options);
  return distances.map((_, k) => B[3 * k + 2]);
}

/** Near-wire asymptote |B| = μ0 |I| / (2π d) (infinite straight wire). */
export function nearFieldMagnitude(current: number, d: number): number {
  return (MU0 * Math.abs(current)) / (2 * Math.PI * d);
}

/**
 * Coefficient k of the far-field asymptote B_z ≈ k / d² along unit direction û, for an
 * open filament: k = μ0 I / 4π · (c × û)_z with c the chord. Returns 0 for closed wires.
 */
export function farFieldBzCoefficient(f: Filament, current: number, direction: Vector3): number {
  if (f.closed || f.points.length < 2) return 0;
  const a = f.points[0], b = f.points[f.points.length - 1];
  const cx = b.x - a.x, cy = b.y - a.y;
  return MU0_OVER_4PI * current * (cx * direction.y - cy * direction.x);
}

/** Local log–log slope d ln|y| / d ln x at index k (central difference). */
export function localLogSlope(x: Float64Array, y: Float64Array, k: number): number {
  const i0 = Math.max(0, k - 1), i1 = Math.min(x.length - 1, k + 1);
  return (Math.log(Math.abs(y[i1])) - Math.log(Math.abs(y[i0]))) / (Math.log(x[i1]) - Math.log(x[i0]));
}
