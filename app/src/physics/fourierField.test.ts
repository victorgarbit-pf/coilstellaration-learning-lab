/**
 * Quadrature field of smooth Fourier coils: checked against an analytic loop, against the
 * polyline operator, and against CoilStellaration's exported normalized_field_error.
 */
import { describe, expect, it } from "vitest";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import regcoil from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import desc from "../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import { circularLoopField } from "./analytic";
import { CoilsetData } from "./coilset";
import { fourierSeries } from "./fourierCurve";
import { derivativeSeries, quadratureCoils, quadratureField, quadratureNormalField } from "./fourierField";
import { BoundaryData, surfaceGrid } from "./surface";

describe("derivativeSeries", () => {
  it("matches a finite difference", () => {
    const c = [0.2, -0.4, 1, 0.3, -0.1];
    const d = derivativeSeries(c), h = 1e-6;
    for (const s of [0, 0.4, 2, 5]) expect(fourierSeries(d, s)).toBeCloseTo((fourierSeries(c, s + h) - fourierSeries(c, s - h)) / (2 * h), 7);
  });
});

describe("quadratureField", () => {
  it("matches the analytic field of a circular loop off axis", () => {
    // Loop of radius 0.5 m in z = 0, 1 MA, one coil, no symmetry copies.
    const cs: CoilsetData = { coil_x_n: [[0, 0, 0.5]], coil_y_n: [[0.5, 0, 0]], coil_z_n: [[0, 0, 0]], currents: [1e6], n_field_periods: 1, is_stellarator_symmetric: false };
    const q = quadratureCoils(cs, 64);
    for (const p of [{ x: 0.2, y: 0.1, z: 0.15 }, { x: 0.3, y: -0.2, z: 0.3 }]) {
      const B = quadratureField(q, p);
      const rho = Math.hypot(p.x, p.y);
      const { Brho, Bz } = circularLoopField(1e6, 0.5, rho, p.z);
      const ref = { x: (Brho * p.x) / rho, y: (Brho * p.y) / rho, z: Bz };
      expect(Math.hypot(B.x - ref.x, B.y - ref.y, B.z - ref.z) / Math.hypot(ref.x, ref.y, ref.z)).toBeLessThan(1e-9);
    }
  });
});

describe("field error on CoilStellaration's grid", () => {
  const b = example.boundary as BoundaryData;
  const g = example.metrics.desc.surface_grid;
  const thetas = Array.from({ length: g.n_theta }, (_, j) => -((j + 0.5) * Math.PI) / g.n_theta);
  const phis = Array.from({ length: g.n_zeta }, (_, i) => (i * 2 * Math.PI) / (b.n_field_periods * g.n_zeta));
  const pts = surfaceGrid(b, thetas, phis);
  // Exponential convergence: 64 points per coil agree to 1e-5, 401 points to the export's
  // rounding (7 significant digits). The 256-piece polyline only reaches 3e-4 (surface.test.ts).
  it.each([
    ["REGCOIL", regcoil.coilset, example.metrics.regcoil.normalized_field_error, 64, 1e-5],
    ["DESC", desc.coilset, example.metrics.desc.normalized_field_error, 64, 1e-5],
    ["REGCOIL", regcoil.coilset, example.metrics.regcoil.normalized_field_error, 401, 1e-7],
    ["DESC", desc.coilset, example.metrics.desc.normalized_field_error, 401, 1e-7],
  ] as const)("%s: |B·n|/|B| matches at all 13,041 nodes with %i points per coil", (_n, cs, ref, n, tol) => {
    const f = quadratureNormalField(quadratureCoils(cs as CoilsetData, n), pts);
    let worst = 0;
    ref.forEach((r, k) => (worst = Math.max(worst, Math.abs(Math.abs(f.bn[k]) / f.bmag[k] - r))));
    expect(worst).toBeLessThan(tol);
  }, 60_000);
});
