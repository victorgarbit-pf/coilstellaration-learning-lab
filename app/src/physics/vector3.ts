/** Minimal 3-vector utilities. Units are whatever the caller uses (SI throughout this app). */

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export const vec3 = (x: number, y: number, z: number): Vector3 => ({ x, y, z });

export const add = (a: Vector3, b: Vector3): Vector3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vector3, b: Vector3): Vector3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vector3, s: number): Vector3 => vec3(a.x * s, a.y * s, a.z * s);
export const dot = (a: Vector3, b: Vector3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vector3, b: Vector3): Vector3 =>
  vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const norm = (a: Vector3): number => Math.hypot(a.x, a.y, a.z);

/** Pack an array of vectors into a flat [x0, y0, z0, x1, ...] buffer. */
export function packPoints(points: readonly Vector3[]): Float64Array {
  const out = new Float64Array(points.length * 3);
  points.forEach((p, i) => {
    out[3 * i] = p.x;
    out[3 * i + 1] = p.y;
    out[3 * i + 2] = p.z;
  });
  return out;
}

export function unpackPoints(flat: Float64Array): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i < flat.length; i += 3) out.push(vec3(flat[i], flat[i + 1], flat[i + 2]));
  return out;
}
