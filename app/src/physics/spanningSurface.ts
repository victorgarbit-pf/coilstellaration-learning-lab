/**
 * A smooth surface stretched across a closed 3D coil, like a soap film (Step 2.3's coloured field
 * surface). Pure geometry.
 *
 * The coil is seen in cylindrical coordinates about the z axis, relative to a cut angle φ (the
 * coil's own toroidal angle): each point has (R, Z) and a toroidal offset δ = its angle − φ. The
 * outline (R, Z) lies in the cut plane; the surface is that plane bent toroidally by δ(R, Z), the
 * coil's offsets interpolated over the plane with mean value coordinates (physics/meanValue.ts):
 *   X(R, Z) = (R cos(φ + δ), R sin(φ + δ), Z).
 * On the outline δ equals the coil's offsets, so the surface meets the coil all round; for a coil
 * lying in the plane it is the plane itself. Outside the outline (not part of the surface, but
 * drawn transparent around it) δ is that of the nearest point of the outline: bounded and
 * continuous, where the interpolation's extrapolation could swing far for a non-convex outline.
 */

import { meanValueInterpolate } from "./meanValue";
import { Vector3, vec3 } from "./vector3";

export interface SpanningSurface {
  /** The cut angle φ [rad]. */
  phi: number;
  /** The coil's outline (R, Z) as used for the interpolation. */
  outline: [number, number][];
  /** Toroidal offset δ(R, Z) [rad]. */
  delta(R: number, Z: number): number;
  point(R: number, Z: number): Vector3;
  /** Unit normal, pointing toward increasing toroidal angle. */
  normal(R: number, Z: number): Vector3;
}

/** Even–odd rule: is (r, z) inside the closed polygon? */
function inside(r: number, z: number, poly: readonly [number, number][]): boolean {
  let a = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ri, zi] = poly[i], [rj, zj] = poly[j];
    if (zi > z !== zj > z && r < ((rj - ri) * (z - zi)) / (zj - zi) + ri) a = !a;
  }
  return a;
}

/** The value at the outline point nearest to (r, z), linear along each edge. */
function nearestOnOutline(r: number, z: number, poly: readonly [number, number][], vals: readonly number[]): number {
  let best = Infinity, value = vals[0];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    const [ar, az] = poly[i], [br, bz] = poly[j];
    const er = br - ar, ez = bz - az;
    const len2 = er * er + ez * ez;
    const u = len2 > 0 ? Math.max(0, Math.min(1, ((r - ar) * er + (z - az) * ez) / len2)) : 0;
    const d = (ar + u * er - r) ** 2 + (az + u * ez - z) ** 2;
    if (d < best) {
      best = d;
      value = vals[i] + u * (vals[j] - vals[i]);
    }
  }
  return value;
}

/**
 * The surface across `coil` (a closed curve's points) at cut angle `phi`, interpolating from at most
 * `maxVertices` of its points (evenly picked).
 */
export function spanningSurface(coil: readonly Vector3[], phi: number, maxVertices = 128): SpanningSurface {
  const step = Math.max(1, Math.ceil(coil.length / maxVertices));
  const used = coil.filter((_, i) => i % step === 0);
  const outline: [number, number][] = used.map((p) => [Math.hypot(p.x, p.y), p.z]);
  const offsets = used.map((p) => {
    const d = Math.atan2(p.y, p.x) - phi;
    return Math.atan2(Math.sin(d), Math.cos(d));
  });
  const delta = (R: number, Z: number) =>
    inside(R, Z, outline) ? meanValueInterpolate(outline, offsets, [R, Z]) : nearestOnOutline(R, Z, outline, offsets);
  const point = (R: number, Z: number) => {
    const a = phi + delta(R, Z);
    return vec3(R * Math.cos(a), R * Math.sin(a), Z);
  };
  const H = 1e-3; // m, finite-difference step for the tangents
  const normal = (R: number, Z: number) => {
    const rp = point(R + H, Z), rm = point(R - H, Z), zp = point(R, Z + H), zm = point(R, Z - H);
    const a = vec3(rp.x - rm.x, rp.y - rm.y, rp.z - rm.z); // ∂X/∂R
    const b = vec3(zp.x - zm.x, zp.y - zm.y, zp.z - zm.z); // ∂X/∂Z
    let n = vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
    const ang = phi + delta(R, Z);
    if (-n.x * Math.sin(ang) + n.y * Math.cos(ang) < 0) n = vec3(-n.x, -n.y, -n.z);
    const len = Math.hypot(n.x, n.y, n.z);
    return vec3(n.x / len, n.y / len, n.z / len);
  };
  return { phi, outline, delta, point, normal };
}
