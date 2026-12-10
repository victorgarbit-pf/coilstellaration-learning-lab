/**
 * Closed planar curves: resampling, conversion of a node polygon to a Fourier description
 * (Step 2.2), and how close two curves are.
 *
 * Both curves are resampled uniformly by arc length; the gap is the mean distance from
 * the samples of each curve to the other curve, averaged over both directions (a
 * symmetric mean "chamfer" distance). Zero only if the curves coincide; it does not
 * depend on where the vertices sit along the curve.
 */

import { distanceToFilament, filamentSegments } from "./filament";
import { samplePlanarSeries } from "./fourierCurve";
import { createDescent } from "./optimize";
import { Vector3, vec3 } from "./vector3";

/** n points spaced equally by arc length along a closed polyline. */
export function resampleClosed(points: readonly Vector3[], n: number): Vector3[] {
  const m = points.length;
  const cum = [0];
  for (let i = 0; i < m; i++) {
    const a = points[i], b = points[(i + 1) % m];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const total = cum[m];
  const out: Vector3[] = [];
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const t = (total * k) / n;
    while (seg < m - 1 && cum[seg + 1] <= t) seg++;
    const a = points[seg], b = points[(seg + 1) % m];
    const len = cum[seg + 1] - cum[seg];
    const u = len > 0 ? (t - cum[seg]) / len : 0;
    out.push(vec3(a.x + u * (b.x - a.x), a.y + u * (b.y - a.y), a.z + u * (b.z - a.z)));
  }
  return out;
}

/**
 * DESC-layout Fourier coefficients [sin N … sin 1, const, cos 1 … cos N] of a periodic signal
 * sampled at s_k = 2πk/M (k = 0 … M−1): the discrete Fourier series, truncated at N. Exact for
 * a series with at most N modes when M > 2N.
 */
export function seriesFromSamples(values: readonly number[], N: number): number[] {
  const M = values.length;
  const out = new Array<number>(2 * N + 1).fill(0);
  for (let k = 0; k < M; k++) {
    const s = (2 * Math.PI * k) / M, v = values[k];
    out[N] += v / M;
    for (let n = 1; n <= N; n++) {
      out[N + n] += (2 / M) * v * Math.cos(n * s);
      out[N - n] += (2 / M) * v * Math.sin(n * s);
    }
  }
  return out;
}

/**
 * Convert a closed node polygon (e.g. the 8 nodes of Step 2.1) into an N-mode Fourier curve:
 * walk the polygon at constant speed (s proportional to arc length, starting at the first
 * node, in node order), then keep the first N modes of x(s) and y(s). Corners get rounded:
 * N modes cannot follow a sharp corner.
 */
export function fourierFromPolygon(points: readonly Vector3[], N: number, samples = 256): { u: number[]; v: number[] } {
  const pts = resampleClosed(points, samples);
  return { u: seriesFromSamples(pts.map((p) => p.x), N), v: seriesFromSamples(pts.map((p) => p.y), N) };
}

function meanDistance(from: readonly Vector3[], to: readonly Vector3[]): number {
  const flat = new Float64Array(3 * from.length);
  from.forEach((p, k) => flat.set([p.x, p.y, p.z], 3 * k));
  const d = distanceToFilament(filamentSegments({ points: to, closed: true }), flat);
  let s = 0;
  for (const v of d) s += v;
  return s / d.length;
}

/** Symmetric mean distance between two closed curves [same units as the input]. */
export function closedCurveGap(a: readonly Vector3[], b: readonly Vector3[], samples = 256): number {
  return 0.5 * (meanDistance(resampleClosed(a, samples), b) + meanDistance(resampleClosed(b, samples), a));
}

/**
 * Gradient descent (optimize.ts) on the coefficients of a planar Fourier curve
 * (u(s), v(s), DESC layout, same N for both) to minimise its gap to a target curve.
 */
export function createSeriesFit(u0: readonly number[], v0: readonly number[], target: readonly Vector3[], curveSamples = 96) {
  const m = u0.length;
  const split = (x: readonly number[]) => ({ u: x.slice(0, m), v: x.slice(m) });
  const objective = (x: number[]) => {
    const { u, v } = split(x);
    return closedCurveGap(samplePlanarSeries(u, v, curveSamples), target, 128);
  };
  const d = createDescent([...u0, ...v0], objective, { initialStep: 0.01, maxStep: 0.05 });
  return {
    step(iterations: number) {
      const r = d.step(iterations);
      return { ...split(d.x), losses: r.losses, loss: d.loss, converged: r.converged };
    },
  };
}
