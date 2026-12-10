/**
 * Closed curves in DESC's FourierXYZCoil representation, as stored by CoilStellaration.
 *
 * Source: coilstellaration c60811b, src/coilstellaration/types.py `Coilset`:
 *   x(s) = Σ_{n=−N}^{N} X_n f_n(s),  f_n = cos(n s) for n ≥ 0, sin(|n| s) for n < 0,
 *   coefficient layout [sin N, …, sin 1, const, cos 1, …, cos N] (length 2N + 1),
 *   parameter s ∈ [0, 2π). Same for y and z.
 */

import { Vector3 } from "./vector3";

/** Value of one coordinate series at parameter s. */
export function fourierSeries(coeffs: readonly number[], s: number): number {
  const N = (coeffs.length - 1) / 2;
  if (!Number.isInteger(N)) throw new Error(`expected 2N+1 coefficients, got ${coeffs.length}`);
  let v = 0;
  for (let i = 0; i < coeffs.length; i++) {
    const n = i - N;
    v += coeffs[i] * (n < 0 ? Math.sin(-n * s) : Math.cos(n * s));
  }
  return v;
}

export interface FourierXYZ {
  x: readonly number[];
  y: readonly number[];
  z: readonly number[];
}

/** n points at s_k = 2πk/n, k = 0 … n−1 (the closing point s = 2π is not repeated). */
export function sampleFourierXYZ(c: FourierXYZ, n: number): Vector3[] {
  return Array.from({ length: n }, (_, k) => {
    const s = (2 * Math.PI * k) / n;
    return { x: fourierSeries(c.x, s), y: fourierSeries(c.y, s), z: fourierSeries(c.z, s) };
  });
}

/** Keep modes |n| ≤ N of a DESC-layout series (N ≤ the series' own N). */
export function truncateModes(coeffs: readonly number[], N: number): number[] {
  const M = (coeffs.length - 1) / 2;
  if (N >= M) return [...coeffs];
  return coeffs.slice(M - N, M + N + 1);
}

/** Pad a DESC-layout series with zero modes up to N. */
export function padModes(coeffs: readonly number[], N: number): number[] {
  const M = (coeffs.length - 1) / 2;
  if (N <= M) return [...coeffs];
  const z = new Array(N - M).fill(0);
  return [...z, ...coeffs, ...z];
}

/** The same curve traversed backwards (s → −s): sine coefficients change sign. */
export function reverseSeries(coeffs: readonly number[]): number[] {
  const N = (coeffs.length - 1) / 2;
  return coeffs.map((c, i) => (i < N ? -c : c));
}

/**
 * Coefficients of a·(r(s) − c) for a 3D DESC-layout curve r(s): projecting a Fourier
 * curve onto an axis is linear, so the result is again a Fourier series, exactly.
 */
export function projectSeries(c: FourierXYZ, axis: { x: number; y: number; z: number }, origin: { x: number; y: number; z: number }): number[] {
  const N = (c.x.length - 1) / 2;
  return c.x.map((_, i) => {
    const v = axis.x * c.x[i] + axis.y * c.y[i] + axis.z * c.z[i];
    return i === N ? v - (axis.x * origin.x + axis.y * origin.y + axis.z * origin.z) : v;
  });
}

/** n points of the planar curve (u(s), v(s), 0), s_k = 2πk/n. */
export function samplePlanarSeries(u: readonly number[], v: readonly number[], n: number): Vector3[] {
  return Array.from({ length: n }, (_, k) => {
    const s = (2 * Math.PI * k) / n;
    return { x: fourierSeries(u, s), y: fourierSeries(v, s), z: 0 };
  });
}
