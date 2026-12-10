import { Vector3 } from "./vector3";

/**
 * A current-carrying filament represented as a piecewise-linear curve.
 *
 * `points` are vertices in metres. Current flows from points[0] towards points[n-1]
 * (and, when `closed`, back from points[n-1] to points[0]). A positive current flows
 * along that orientation; a negative current flows against it.
 *
 * An infinitely thin filament is an idealisation: the field diverges as 1/d at
 * distance d from the wire. Real conductors have finite cross-section.
 */
export interface Filament {
  points: readonly Vector3[];
  closed: boolean;
}

/** Straight segments of a filament as flat [x, y, z, ...] start/end buffers. */
export interface Segments {
  start: Float64Array;
  end: Float64Array;
  count: number;
}

export function filamentSegments(f: Filament): Segments {
  const n = f.points.length;
  const count = n < 2 ? 0 : f.closed ? n : n - 1;
  const start = new Float64Array(3 * count);
  const end = new Float64Array(3 * count);
  for (let s = 0; s < count; s++) {
    const a = f.points[s];
    const b = f.points[(s + 1) % n];
    start[3 * s] = a.x;
    start[3 * s + 1] = a.y;
    start[3 * s + 2] = a.z;
    end[3 * s] = b.x;
    end[3 * s + 1] = b.y;
    end[3 * s + 2] = b.z;
  }
  return { start, end, count };
}

export function filamentLength(f: Filament): number {
  const { start, end, count } = filamentSegments(f);
  let L = 0;
  for (let s = 0; s < count; s++) {
    L += Math.hypot(end[3 * s] - start[3 * s], end[3 * s + 1] - start[3 * s + 1], end[3 * s + 2] - start[3 * s + 2]);
  }
  return L;
}

/** Euclidean distance from point p to the segment [a, b]. */
function pointSegmentDistance(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const L2 = dx * dx + dy * dy + dz * dz;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  const ex = px - (ax + t * dx), ey = py - (ay + t * dy), ez = pz - (az + t * dz);
  return Math.sqrt(ex * ex + ey * ey + ez * ez);
}

/** Minimum distance from each evaluation point (flat buffer) to the filament. */
export function distanceToFilament(segments: Segments, points: Float64Array): Float64Array {
  const nPts = points.length / 3;
  const out = new Float64Array(nPts).fill(Infinity);
  const { start, end, count } = segments;
  for (let i = 0; i < nPts; i++) {
    const px = points[3 * i], py = points[3 * i + 1], pz = points[3 * i + 2];
    let best = Infinity;
    for (let s = 0; s < count; s++) {
      const d = pointSegmentDistance(
        px, py, pz,
        start[3 * s], start[3 * s + 1], start[3 * s + 2],
        end[3 * s], end[3 * s + 1], end[3 * s + 2],
      );
      if (d < best) best = d;
    }
    out[i] = best;
  }
  return out;
}

/**
 * Signed area enclosed by the projection of a closed filament onto the xy-plane [m²]
 * (shoelace formula). Positive when the vertices run counter-clockwise seen from +z.
 * For a planar loop in z = 0 carrying current I, I · signedArea is the z-component of
 * its magnetic dipole moment [A·m²].
 */
export function signedAreaXY(points: readonly Vector3[]): number {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** n vertices on the ellipse (x/a)² + (y/b)² = 1 in z = 0, counter-clockwise from (a, 0). */
export function ellipseVertices(a: number, b: number, n: number): Vector3[] {
  return Array.from({ length: n }, (_, k) => {
    const t = (2 * Math.PI * k) / n;
    return { x: a * Math.cos(t), y: b * Math.sin(t), z: 0 };
  });
}

/**
 * A straight wire of length `length` bent into a circular arc, for the "close the wire" animation
 * of Step 2.1. Pure geometry (no field): `segments + 1` vertices at equal arc-length steps.
 *
 * t = 0: straight along x, centred on the origin, first vertex at x = −length/2.
 * t ∈ (0, 1): an arc of angle 2πt and the same length, bulging toward −y, its midpoint at
 *   (0, −t·ρ₁) with ρ₁ = length/(2π), so it slides down as it bends.
 * t = 1: a full circle of radius ρ₁ centred on the origin; the last vertex meets the first.
 * The vertices run counter-clockwise seen from +z (current in the +x direction at the bottom).
 */
export function bentWire(length: number, segments: number, t: number): Vector3[] {
  const theta = 2 * Math.PI * Math.min(1, Math.max(0, t));
  const rhoFinal = length / (2 * Math.PI);
  const midY = -t * rhoFinal;
  return Array.from({ length: segments + 1 }, (_, k) => {
    const s = (k / segments) * length; // arc length from the first vertex
    if (theta < 1e-9) return { x: s - length / 2, y: midY, z: 0 };
    const rho = length / theta;
    const phi = theta * (s / length - 0.5);
    return { x: rho * Math.sin(phi), y: midY + rho * (1 - Math.cos(phi)), z: 0 };
  });
}
