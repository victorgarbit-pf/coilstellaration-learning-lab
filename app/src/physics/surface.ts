/**
 * The plasma boundary: a ConStellaration `SurfaceRZFourier` (stellarator-symmetric), its
 * points and outward unit normals, and the normal field B·n of a coilset on it.
 *
 *   R(θ, φ) = Σ_{m,n} r_cos[m][n] cos(mθ − n·NFP·φ)
 *   Z(θ, φ) = Σ_{m,n} z_sin[m][n] sin(mθ − n·NFP·φ)
 *   (x, y, z) = (R cos φ, R sin φ, Z)
 *
 * with m = 0…M (row) and n = −N…N (column index n + N). φ is the geometric toroidal angle.
 * The convention (including the sign of θ) is checked against CoilStellaration's own metrics:
 * surface.test.ts recomputes `normalized_field_error` = |B·n| / |B| on the exported grid.
 */

import { CurrentCarryingFilament, biotSavartSum } from "./biotSavart";
import { Vector3, vec3 } from "./vector3";

export interface BoundaryData {
  r_cos: number[][];
  z_sin: number[][];
  n_field_periods: number;
}

export interface SurfacePoint {
  position: Vector3;
  /** Outward unit normal. */
  normal: Vector3;
}

/** Point and outward unit normal of the boundary at (θ, φ). */
export function surfacePoint(b: BoundaryData, theta: number, phi: number): SurfacePoint {
  const N = (b.r_cos[0].length - 1) / 2;
  const nfp = b.n_field_periods;
  let R = 0, Z = 0, Rt = 0, Zt = 0, Rp = 0, Zp = 0;
  for (let m = 0; m < b.r_cos.length; m++) {
    for (let j = 0; j < b.r_cos[m].length; j++) {
      const n = j - N;
      const a = m * theta - n * nfp * phi;
      const c = Math.cos(a), s = Math.sin(a);
      const rc = b.r_cos[m][j], zs = b.z_sin[m][j];
      R += rc * c;
      Z += zs * s;
      Rt += -rc * m * s; // ∂R/∂θ
      Zt += zs * m * c;
      Rp += rc * n * nfp * s; // ∂R/∂φ
      Zp += -zs * n * nfp * c;
    }
  }
  const cp = Math.cos(phi), sp = Math.sin(phi);
  // ∂r/∂θ = (Rt cos φ, Rt sin φ, Zt);  ∂r/∂φ = (Rp cos φ − R sin φ, Rp sin φ + R cos φ, Zp)
  const tx = Rt * cp, ty = Rt * sp, tz = Zt;
  const px = Rp * cp - R * sp, py = Rp * sp + R * cp, pz = Zp;
  // ∂r/∂φ × ∂r/∂θ points outward for θ increasing counter-clockwise in (R, Z) (checked below).
  let nx = py * tz - pz * ty, ny = pz * tx - px * tz, nz = px * ty - py * tx;
  const len = Math.hypot(nx, ny, nz);
  nx /= len;
  ny /= len;
  nz /= len;
  // Make it outward whatever the orientation: compare with the direction away from the
  // cross-section's centre (R0, Z0), its m = 0 part (`boundaryCentre`).
  const { R: R0, Z: Z0 } = boundaryCentre(b, phi);
  const ox = (R - R0) * cp, oy = (R - R0) * sp, oz = Z - Z0;
  const sign = nx * ox + ny * oy + nz * oz < 0 ? -1 : 1;
  return { position: vec3(R * cp, R * sp, Z), normal: vec3(sign * nx, sign * ny, sign * nz) };
}

/**
 * The centre of the boundary's cross-section at toroidal angle φ: its m = 0 Fourier terms,
 *   R0(φ) = Σ_n r_cos[0][n] cos(n·NFP·φ),  Z0(φ) = −Σ_n z_sin[0][n] sin(n·NFP·φ),
 * which are exactly the averages of R(θ, φ) and Z(θ, φ) over θ (every m ≥ 1 term averages to 0).
 */
export function boundaryCentre(b: BoundaryData, phi: number): { R: number; Z: number } {
  const N = (b.r_cos[0].length - 1) / 2;
  const nfp = b.n_field_periods;
  let R = 0, Z = 0;
  for (let j = 0; j < b.r_cos[0].length; j++) {
    const a = -(j - N) * nfp * phi;
    R += b.r_cos[0][j] * Math.cos(a);
    Z += b.z_sin[0][j] * Math.sin(a);
  }
  return { R, Z };
}

/**
 * The boundary's centre line: `boundaryCentre` at n equally spaced angles round the torus, as
 * (x, y, z) points of a closed curve. A geometric "spine" of the plasma; it is not the magnetic
 * axis (which an equilibrium code computes), only the middle of the boundary's cross-sections.
 */
export function boundaryCentreLine(b: BoundaryData, n: number): Vector3[] {
  return Array.from({ length: n }, (_, k) => {
    const phi = (2 * Math.PI * k) / n;
    const { R, Z } = boundaryCentre(b, phi);
    return vec3(R * Math.cos(phi), R * Math.sin(phi), Z);
  });
}

/** Points and normals on a θ × φ grid: index k = i·nTheta + j (θ fastest), as DESC orders nodes. */
export function surfaceGrid(b: BoundaryData, thetas: readonly number[], phis: readonly number[]): SurfacePoint[] {
  const out: SurfacePoint[] = [];
  for (const phi of phis) for (const theta of thetas) out.push(surfacePoint(b, theta, phi));
  return out;
}

export interface NormalField {
  /** B·n [T], signed: > 0 where the field leaves the surface. */
  bn: Float64Array;
  /** |B| [T]. */
  bmag: Float64Array;
}

/** B·n and |B| of the coils at each surface point (coils only, no plasma current). */
export function normalField(coils: readonly CurrentCarryingFilament[], pts: readonly SurfacePoint[]): NormalField {
  const B = biotSavartSum(coils, pts.map((p) => p.position));
  const bn = new Float64Array(pts.length), bmag = new Float64Array(pts.length);
  B.forEach((b, k) => {
    const n = pts[k].normal;
    bn[k] = b.x * n.x + b.y * n.y + b.z * n.z;
    bmag[k] = Math.hypot(b.x, b.y, b.z);
  });
  return { bn, bmag };
}
