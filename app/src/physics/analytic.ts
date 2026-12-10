/**
 * Closed-form magnetic fields used to validate the numerical Biot–Savart operator.
 * These are independent derivations: none of them reuse the Hanson–Hirshman expression.
 */

import { MU0, MU0_OVER_4PI } from "./constants";
import { Vector3, cross, dot, norm, scale, sub, vec3 } from "./vector3";

/** |B| at distance rho from an infinite straight wire: μ0 I / (2π ρ). */
export function infiniteWireFieldMagnitude(current: number, rho: number): number {
  return (MU0 * current) / (2 * Math.PI * rho);
}

/**
 * Field of a finite straight segment a→b via the angle formula:
 *   B = μ0 I / (4π ρ) · (l_b/√(l_b²+ρ²) − l_a/√(l_a²+ρ²)) · (û × ρ̂)
 * where û is the segment direction, ρ the perpendicular distance from the line, and
 * l_a, l_b the signed positions of a, b along the line measured from the foot point.
 */
export function finiteSegmentField(a: Vector3, b: Vector3, current: number, p: Vector3): Vector3 {
  const d = sub(b, a);
  const L = norm(d);
  const u = scale(d, 1 / L);
  const tFoot = dot(sub(p, a), u); // foot point = a + tFoot·u
  const foot = vec3(a.x + tFoot * u.x, a.y + tFoot * u.y, a.z + tFoot * u.z);
  const rhoVec = sub(p, foot);
  const rho = norm(rhoVec);
  if (rho === 0) return vec3(0, 0, 0); // on the line (outside the segment): no field
  const la = -tFoot;
  const lb = L - tFoot;
  const mag =
    ((MU0_OVER_4PI * current) / rho) *
    (lb / Math.hypot(lb, rho) - la / Math.hypot(la, rho));
  return scale(cross(u, scale(rhoVec, 1 / rho)), mag);
}

/** B_z on the symmetry axis of a circular loop: μ0 I R² / (2 (R² + z²)^{3/2}). */
export function circularLoopOnAxisBz(current: number, radius: number, z: number): number {
  return (MU0 * current * radius * radius) / (2 * Math.pow(radius * radius + z * z, 1.5));
}

/** B_z at the centre of a regular N-gon with circumradius R: μ0 I N tan(π/N) / (2π R). */
export function regularPolygonCenterBz(current: number, circumradius: number, nSides: number): number {
  return (MU0 * current * nSides * Math.tan(Math.PI / nSides)) / (2 * Math.PI * circumradius);
}

/**
 * Complete elliptic integrals K(m) and E(m) with parameter m = k², 0 ≤ m < 1,
 * via the arithmetic–geometric mean (quadratic convergence).
 */
export function ellipticKE(m: number): { K: number; E: number } {
  if (m < 0 || m >= 1) throw new RangeError(`ellipticKE requires 0 ≤ m < 1, got ${m}`);
  let a = 1;
  let b = Math.sqrt(1 - m);
  let c = Math.sqrt(m);
  let sum = 0.5 * c * c; // n = 0 term: 2^{-1} c0²
  let pow2 = 0.5;
  for (let n = 0; n < 64 && Math.abs(c) > 1e-17; n++) {
    const an = 0.5 * (a + b);
    const bn = Math.sqrt(a * b);
    c = 0.5 * (a - b);
    a = an;
    b = bn;
    pow2 *= 2;
    sum += pow2 * c * c;
  }
  const K = Math.PI / (2 * a);
  return { K, E: K * (1 - sum) };
}

/**
 * Off-axis field of a circular loop of radius R in the z = 0 plane, centred at the origin,
 * current I flowing counter-clockwise seen from +z. Returns cylindrical (B_rho, B_z) at
 * cylindrical coordinates (rho, z). Standard elliptic-integral solution (e.g. Simpson et
 * al., NASA/TM-2001-210041; Jackson §5.5).
 */
export function circularLoopField(
  current: number,
  radius: number,
  rho: number,
  z: number,
): { Brho: number; Bz: number } {
  const R = radius;
  const s = R * R + rho * rho + z * z;
  const alpha2 = s - 2 * R * rho;
  const beta2 = s + 2 * R * rho;
  const beta = Math.sqrt(beta2);
  const m = 1 - alpha2 / beta2;
  const { K, E } = ellipticKE(m);
  const C = (MU0 * current) / Math.PI;
  const Bz = (C / (2 * alpha2 * beta)) * ((R * R - rho * rho - z * z) * E + alpha2 * K);
  const Brho = rho === 0 ? 0 : ((C * z) / (2 * alpha2 * beta * rho)) * (s * E - alpha2 * K);
  return { Brho, Bz };
}

/**
 * Leading far-field term of a closed planar loop in z = 0, evaluated in its own plane at
 * distance d from the loop: the field of a magnetic dipole m = I·A ẑ at a point with
 * m·r̂ = 0, i.e. B_z = −μ0 m / (4π d³). Valid for d ≫ loop size.
 */
export function planarLoopFarFieldBz(current: number, signedArea: number, d: number): number {
  return (-MU0_OVER_4PI * current * signedArea) / (d * d * d);
}
