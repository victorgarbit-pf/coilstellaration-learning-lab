/**
 * Biot–Savart field of smooth Fourier coils by quadrature in the curve parameter, as DESC
 * evaluates FourierXYZCoil fields (`biot_savart_quad`, desc/coils.py):
 *
 *   B(x) = μ0 I / 4π ∫₀^{2π} r'(s) × (x − r(s)) / |x − r(s)|³ ds
 *        ≈ μ0 I / 4π · (2π/n) Σ_k r'(s_k) × (x − r(s_k)) / |x − r(s_k)|³,   s_k = 2πk/n.
 *
 * The integrand is smooth and periodic, so this rule converges exponentially once the
 * point spacing is well below the distance to the coil: far fewer points than the polyline
 * (exact-segment) operator needs for the same accuracy on the plasma boundary (tested). It is
 * not suitable close to a coil (use biotSavart.ts there).
 */

import { CoilsetData, expandCoilset } from "./coilset";
import { MU0_OVER_4PI } from "./constants";
import { SurfacePoint, NormalField } from "./surface";
import { Vector3 } from "./vector3";

/** Coefficients of d/ds of a DESC-layout series [sin N … sin 1, const, cos 1 … cos N]. */
export function derivativeSeries(coeffs: readonly number[]): number[] {
  const N = (coeffs.length - 1) / 2;
  const out = new Array(coeffs.length).fill(0);
  for (let n = 1; n <= N; n++) {
    const sin = coeffs[N - n], cos = coeffs[N + n];
    out[N + n] = n * sin; // d/ds a sin(ns) = n a cos(ns)
    out[N - n] = -n * cos; // d/ds b cos(ns) = −n b sin(ns)
  }
  return out;
}

export interface QuadratureCoils {
  /** Flat [x, y, z, …] of all quadrature points of all coils. */
  r: Float64Array;
  /** Flat r'(s_k) · (2π/n) · I · μ0/4π at the same points. */
  w: Float64Array;
}

/**
 * Quadrature points and weighted tangents of every physical coil. The symmetry copies
 * (reflection, rotation) are linear maps, so the tangents of the copies are the derivative
 * series expanded with the same rules.
 */
export function quadratureCoils(cs: CoilsetData, n: number): QuadratureCoils {
  const pos = expandCoilset(cs, n);
  const der = expandCoilset(
    { ...cs, coil_x_n: cs.coil_x_n.map(derivativeSeries), coil_y_n: cs.coil_y_n.map(derivativeSeries), coil_z_n: cs.coil_z_n.map(derivativeSeries) },
    n,
  );
  const total = pos.length * n;
  const r = new Float64Array(3 * total), w = new Float64Array(3 * total);
  pos.forEach((c, i) => {
    const f = (MU0_OVER_4PI * c.current * 2 * Math.PI) / n;
    c.points.forEach((p, k) => {
      const t = der[i].points[k], o = 3 * (i * n + k);
      r[o] = p.x;
      r[o + 1] = p.y;
      r[o + 2] = p.z;
      w[o] = f * t.x;
      w[o + 1] = f * t.y;
      w[o + 2] = f * t.z;
    });
  });
  return { r, w };
}

/** B at one point. */
export function quadratureField(q: QuadratureCoils, p: Vector3): Vector3 {
  let bx = 0, by = 0, bz = 0;
  const { r, w } = q;
  for (let o = 0; o < r.length; o += 3) {
    const dx = p.x - r[o], dy = p.y - r[o + 1], dz = p.z - r[o + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    const inv3 = 1 / (d2 * Math.sqrt(d2));
    bx += (w[o + 1] * dz - w[o + 2] * dy) * inv3;
    by += (w[o + 2] * dx - w[o] * dz) * inv3;
    bz += (w[o] * dy - w[o + 1] * dx) * inv3;
  }
  return { x: bx, y: by, z: bz };
}

/** B·n and |B| at boundary points (same output as surface.ts normalField). */
export function quadratureNormalField(q: QuadratureCoils, pts: readonly SurfacePoint[]): NormalField {
  const bn = new Float64Array(pts.length), bmag = new Float64Array(pts.length);
  pts.forEach((p, k) => {
    const B = quadratureField(q, p.position);
    bn[k] = B.x * p.normal.x + B.y * p.normal.y + B.z * p.normal.z;
    bmag[k] = Math.hypot(B.x, B.y, B.z);
  });
  return { bn, bmag };
}
