/**
 * Engineering metrics checked against analytic curves and against CoilStellaration's own
 * exported metrics for the curated example (REGCOIL and DESC coilsets): coil_curvatures,
 * coil_to_coil_min_distances, coil_to_plasma_min_distances (metrics_utils_v2.py).
 */
import { describe, expect, it } from "vitest";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import regcoil from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import desc from "../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import { CoilsetData, expandCoilset } from "./coilset";
import { COIL_EVAL_POINTS, coilCurvatures, coilToCoilMin, coilToCoilMinBrute, coilToPlasmaMin, coilToPlasmaMinBrute, curvatureAt, maxAbsCurvature, seriesDerivatives } from "./constraints";
import { BoundaryData, surfaceGrid } from "./surface";

const b = example.boundary as BoundaryData;
const sets: [string, CoilsetData, typeof example.metrics.desc][] = [
  ["regcoil", regcoil.coilset as CoilsetData, example.metrics.regcoil],
  ["desc", desc.coilset as CoilsetData, example.metrics.desc],
];

describe("seriesDerivatives", () => {
  it("matches finite differences", () => {
    const c = [0.3, -0.2, 1.1, 0.4, 0.05];
    const h = 1e-5, s = 0.7;
    const f = (t: number) => seriesDerivatives(c, t)[0];
    const [, d1, d2] = seriesDerivatives(c, s);
    expect(d1).toBeCloseTo((f(s + h) - f(s - h)) / (2 * h), 8);
    expect(d2).toBeCloseTo((f(s + h) - 2 * f(s) + f(s - h)) / (h * h), 4);
  });
});

describe("curvatureAt", () => {
  it("is +1/R on a circle, with the normal pointing to its centre", () => {
    // x = 2 + 0.5 cos s, y = 0.5 sin s, z = 1 (layout [sin 1, const, cos 1]).
    const c = { x: [0, 2, 0.5], y: [0.5, 0, 0], z: [0, 1, 0] };
    for (const s of [0, 1, 2.5, 4]) {
      const p = curvatureAt(c, s);
      expect(p.kappa).toBeCloseTo(2, 12);
      expect(p.position.x + 0.5 * p.normal.x).toBeCloseTo(2, 12);
      expect(p.position.y + 0.5 * p.normal.y).toBeCloseTo(0, 12);
    }
  });

  it("is negative where a curve bends away from its centre", () => {
    // A bean: x = cos s + 0.4 cos 2s, y = sin s (concave near s = π).
    const c = { x: [0, 0, 0, 1, 0.4], y: [0, 1, 0, 0, 0], z: [0, 0, 0, 0, 0] };
    expect(curvatureAt(c, 0).kappa).toBeGreaterThan(0);
    expect(curvatureAt(c, Math.PI).kappa).toBeLessThan(0);
  });
});

describe.each(sets)("%s coilset vs CoilStellaration's metrics", (_, cs, m) => {
  const a = m.minor_radius;

  it("signed curvatures match coil_curvatures at all 6 × 401 points", () => {
    const ours = coilCurvatures(cs);
    let worst = 0;
    ours.forEach((row, i) => row.forEach((k, j) => (worst = Math.max(worst, Math.abs(k - m.coil_curvatures[i][j]) / Math.max(1, Math.abs(k))))));
    expect(worst).toBeLessThan(1e-6); // exported values are rounded to 7 significant digits
    // The benchmark's max_normalized_coil_curvature: max |κ| · a.
    const flat = m.coil_curvatures.flat();
    expect(maxAbsCurvature(ours) * a).toBeCloseTo(Math.max(...flat.map(Math.abs)) * a, 6);
  });

  it("coil-to-coil minimum distances match coil_to_coil_min_distances (36 coils)", () => {
    const coils = expandCoilset(cs, COIL_EVAL_POINTS);
    const perPeriod = coils.length / cs.n_field_periods;
    const ours = coilToCoilMin(coils, perPeriod).map((p) => p.distance);
    m.coil_to_coil_min_distances.forEach((d, k) => expect(ours[k % perPeriod]).toBeCloseTo(d, 9));
  });

  it("coil-to-plasma minimum distances match coil_to_plasma_min_distances (36 coils)", () => {
    // DESC LinearGrid(M=80, N=80, NFP, sym=False): 161 θ × 161 ζ per period, copied to all periods.
    const nfp = b.n_field_periods;
    const thetas = Array.from({ length: 161 }, (_, j) => (2 * Math.PI * j) / 161);
    const phis = Array.from({ length: 161 * nfp }, (_, i) => (2 * Math.PI * i) / (161 * nfp));
    const plasma = { points: surfaceGrid(b, thetas, phis).map((p) => p.position), nTheta: 161, nPhi: 161 * nfp };
    const coils = expandCoilset(cs, COIL_EVAL_POINTS);
    const perPeriod = coils.length / nfp;
    const ours = coilToPlasmaMin(coils, perPeriod, plasma).map((p) => p.distance);
    m.coil_to_plasma_min_distances.forEach((d, k) => expect(ours[k % perPeriod]).toBeCloseTo(d, 6));
  }, 30_000);
});

describe("pruned search = brute force", () => {
  // An edited coilset (coils scaled about their centres), on coarser samples so the brute force is quick.
  const D = desc.coilset as CoilsetData;
  const N = (D.coil_x_n[0].length - 1) / 2;
  for (const k of [0.93, 1.08]) {
    const S = (A: number[][]) => A.map((r) => r.map((v, j) => (j === N ? v : v * k)));
    const cs = { ...D, coil_x_n: S(D.coil_x_n), coil_y_n: S(D.coil_y_n), coil_z_n: S(D.coil_z_n) };
    it(`coils scaled by ${k}`, () => {
      const coils = expandCoilset(cs, 150);
      const nT = 70, nP = 50 * 3;
      const plasma = {
        points: surfaceGrid(b, Array.from({ length: nT }, (_, j) => (2 * Math.PI * j) / nT), Array.from({ length: nP }, (_, i) => (2 * Math.PI * i) / nP)).map((p) => p.position),
        nTheta: nT,
        nPhi: nP,
      };
      const c2c = coilToCoilMin(coils, 12), c2cB = coilToCoilMinBrute(coils, 12);
      c2c.forEach((p, i) => {
        expect(p.distance).toBeCloseTo(c2cB[i].distance, 14);
        expect(Math.hypot(p.from.x - p.to.x, p.from.y - p.to.y, p.from.z - p.to.z)).toBeCloseTo(p.distance, 14);
      });
      const c2p = coilToPlasmaMin(coils, 12, plasma), c2pB = coilToPlasmaMinBrute(coils, 12, plasma.points);
      c2p.forEach((p, i) => {
        expect(p.distance).toBeCloseTo(c2pB[i].distance, 14);
        expect(Math.hypot(p.from.x - p.to.x, p.from.y - p.to.y, p.from.z - p.to.z)).toBeCloseTo(p.distance, 14);
      });
    }, 30_000);
  }
});
