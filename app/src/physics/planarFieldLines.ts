/**
 * Field lines near a planar coil (in z = 0), for the 3D view of Step 2.1.
 *
 * A field line solves dx/ds = B/|B| (s = arc length), integrated here with classic RK4. The view
 * draws short pieces of field line through a grid of points on the plane.
 */

import { Vector3, vec3 } from "./vector3";

export type FieldFn = (p: Vector3) => Vector3;

function rk4Step(field: FieldFn, p: Vector3, h: number, sign: number): Vector3 | null {
  const dir = (q: Vector3): Vector3 | null => {
    const b = field(q);
    const n = Math.hypot(b.x, b.y, b.z);
    if (!(n > 0) || !Number.isFinite(n)) return null;
    return vec3((sign * b.x) / n, (sign * b.y) / n, (sign * b.z) / n);
  };
  const k1 = dir(p);
  if (!k1) return null;
  const k2 = dir(vec3(p.x + (h / 2) * k1.x, p.y + (h / 2) * k1.y, p.z + (h / 2) * k1.z));
  if (!k2) return null;
  const k3 = dir(vec3(p.x + (h / 2) * k2.x, p.y + (h / 2) * k2.y, p.z + (h / 2) * k2.z));
  if (!k3) return null;
  const k4 = dir(vec3(p.x + h * k3.x, p.y + h * k3.y, p.z + h * k3.z));
  if (!k4) return null;
  return vec3(
    p.x + (h / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    p.y + (h / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    p.z + (h / 6) * (k1.z + 2 * k2.z + 2 * k3.z + k4.z),
  );
}

/**
 * A short piece of the field line through `p`: `halfLength` [m] of arc on each side, with the
 * points in the direction of B (RK4, step `step`). Stops early where the field vanishes.
 */
export function fieldLineSegment(field: FieldFn, p: Vector3, halfLength: number, step: number): Vector3[] {
  const n = Math.max(1, Math.round(halfLength / step));
  const h = halfLength / n;
  const walk = (sign: number) => {
    const out: Vector3[] = [];
    let q = p;
    for (let k = 0; k < n; k++) {
      const r = rk4Step(field, q, h, sign);
      if (!r) break;
      out.push(r);
      q = r;
    }
    return out;
  };
  return [...walk(-1).reverse(), p, ...walk(1)];
}

/** Grid points of the plane z = 0 (n × n over the square [−extent, extent]²), leaving out those closer than `clearance` [m] to any of `avoid` (e.g. the wire, as a distance function). */
export function planeGrid(extent: number, n: number, distanceTo: (p: Vector3) => number, clearance: number): Vector3[] {
  const out: Vector3[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = vec3(-extent + (2 * extent * i) / (n - 1), -extent + (2 * extent * j) / (n - 1), 0);
      if (distanceTo(p) >= clearance) out.push(p);
    }
  }
  return out;
}
