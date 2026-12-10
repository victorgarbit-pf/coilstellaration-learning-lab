/**
 * The plasma boundary and the normal field on it, checked against CoilStellaration's own
 * metrics: normalized_field_error = |B·n| / |B| (metrics_utils_v2.py line 299), exported for
 * the REGCOIL and DESC coilsets of the curated example on DESC's LinearGrid(M=80, N=80).
 */
import { describe, expect, it } from "vitest";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import regcoil from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import desc from "../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import { asFilaments, expandCoilset } from "./coilset";
import { BoundaryData, boundaryCentre, boundaryCentreLine, normalField, surfaceGrid, surfacePoint } from "./surface";
import { stellaratorFlip } from "./coilset";
import { sub } from "./vector3";

const b = example.boundary as BoundaryData;
const grid = example.metrics.regcoil.surface_grid;
const nfp = b.n_field_periods;
// DESC's θ runs the other way round from ConStellaration's: θ_DESC = −θ (found by this test;
// with +θ the worst node differs by 0.18).
const thetas = Array.from({ length: grid.n_theta }, (_, j) => -((j + 0.5) * Math.PI) / grid.n_theta);
const phis = Array.from({ length: grid.n_zeta }, (_, i) => (i * 2 * Math.PI) / (nfp * grid.n_zeta));

describe("surfacePoint", () => {
  it("gives unit normals perpendicular to the surface, pointing outward", () => {
    for (const [theta, phi] of [[0, 0], [1, 0.3], [2.5, 1.2], [4, 2]]) {
      const p = surfacePoint(b, theta, phi);
      expect(Math.hypot(p.normal.x, p.normal.y, p.normal.z)).toBeCloseTo(1, 12);
      const h = 1e-6;
      for (const [dt, dp] of [[h, 0], [0, h]]) {
        const q = surfacePoint(b, theta + dt, phi + dp);
        const t = sub(q.position, p.position);
        expect(Math.abs(t.x * p.normal.x + t.y * p.normal.y + t.z * p.normal.z) / Math.hypot(t.x, t.y, t.z)).toBeLessThan(1e-5);
      }
    }
    // At θ = 0, φ = 0 (outboard midplane) outward is +x.
    expect(surfacePoint(b, 0, 0).normal.x).toBeGreaterThan(0.9);
  });
});

describe("normal field vs CoilStellaration's normalized_field_error", () => {
  const pts = surfaceGrid(b, thetas, phis);
  it.each([
    ["REGCOIL", regcoil.coilset, example.metrics.regcoil.normalized_field_error, 3e-4],
    ["DESC", desc.coilset, example.metrics.desc.normalized_field_error, 3e-4],
  ] as const)("%s: |B·n|/|B| matches at all 13,041 nodes", (_name, cs, ref, tol) => {
    const f = normalField(asFilaments(expandCoilset(cs, 256)), pts);
    let worst = 0;
    ref.forEach((r, k) => (worst = Math.max(worst, Math.abs(Math.abs(f.bn[k]) / f.bmag[k] - r))));
    expect(worst).toBeLessThan(tol);
  }, 120000);
});

describe("the boundary's centre line (Step 2.3's spine)", () => {
  it("is the θ-average of the boundary's R and Z at each φ", () => {
    const nTheta = 64;
    for (const phi of [0, 0.3, 1.1, 2.5]) {
      let R = 0, Z = 0;
      for (let j = 0; j < nTheta; j++) {
        const p = surfacePoint(b, (2 * Math.PI * j) / nTheta, phi).position;
        R += Math.hypot(p.x, p.y) / nTheta;
        Z += p.z / nTheta;
      }
      const c = boundaryCentre(b, phi);
      expect(c.R).toBeCloseTo(R, 10);
      expect(c.Z).toBeCloseTo(Z, 10);
    }
  });

  it("is stellarator symmetric: the half turn about the line φ = π/NFP, z = 0 maps it onto itself", () => {
    const line = boundaryCentreLine(b, 360);
    for (const k of [0, 17, 50, 133, 299]) {
      const q = stellaratorFlip(line[k], nfp, Math.PI);
      // The flipped point is the centre at angle 2π/NFP − φ.
      const phi = (2 * Math.PI) / nfp - (2 * Math.PI * k) / 360;
      const c = boundaryCentre(b, phi);
      expect(q.x).toBeCloseTo(c.R * Math.cos(phi), 10);
      expect(q.y).toBeCloseTo(c.R * Math.sin(phi), 10);
      expect(q.z).toBeCloseTo(c.Z, 10);
    }
  });

  it("crosses z = 0 on the half-turn line, at φ = π/NFP (and at φ = 0), and is not flat", () => {
    expect(boundaryCentre(b, Math.PI / nfp).Z).toBeCloseTo(0, 12);
    expect(boundaryCentre(b, 0).Z).toBeCloseTo(0, 12);
    const zs = boundaryCentreLine(b, 360).map((p) => p.z);
    expect(Math.max(...zs)).toBeGreaterThan(0.04);
  });
});
