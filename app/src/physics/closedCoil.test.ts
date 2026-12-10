/**
 * Closed planar coils (Step 2.1, after closing). Every claim the step makes in its text is checked here.
 */
import { describe, expect, it } from "vitest";
import { planarLoopFarFieldBz } from "./analytic";
import { biotSavartFlat } from "./biotSavart";
import { Filament, ellipseVertices, signedAreaXY } from "./filament";
import { bzAlongRay, localLogSlope, logSpace } from "./profile";
import { vec3 } from "./vector3";

const relErr = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
// A convex coil like the shapes the closed coil of Step 2.1 starts from.
const A = 0.55, B = 0.4, N = 8, I = 500;
const coil: Filament = { points: ellipseVertices(A, B, N), closed: true };

describe("signedAreaXY", () => {
  it("is +1 for a counter-clockwise unit square and −1 clockwise", () => {
    const sq = [vec3(0, 0, 0), vec3(1, 0, 0), vec3(1, 1, 0), vec3(0, 1, 0)];
    expect(signedAreaXY(sq)).toBe(1);
    expect(signedAreaXY([...sq].reverse())).toBe(-1);
  });

  it("matches the area of a polygon inscribed in an ellipse", () => {
    expect(relErr(signedAreaXY(coil.points), (N / 2) * A * B * Math.sin((2 * Math.PI) / N))).toBeLessThan(1e-14);
  });
});

describe("closed coil in its own plane", () => {
  const bzOnEllipse = (s: number, m = 64) => {
    const pts = new Float64Array(3 * m);
    for (let k = 0; k < m; k++) {
      const t = (2 * Math.PI * (k + 0.5)) / m;
      pts[3 * k] = s * A * Math.cos(t);
      pts[3 * k + 1] = s * B * Math.sin(t);
    }
    const b = biotSavartFlat(coil, I, pts);
    return Array.from({ length: m }, (_, k) => b[3 * k + 2]);
  };

  it("points out of the plane (B_z > 0) everywhere inside a counter-clockwise coil", () => {
    for (const s of [0, 0.3, 0.6, 0.85]) for (const b of bzOnEllipse(s)) expect(b).toBeGreaterThan(0);
  });

  it("points into the plane (B_z < 0) everywhere outside it, and is much weaker there", () => {
    const centre = bzOnEllipse(0)[0];
    for (const s of [1.1, 1.5, 2, 5, 20]) {
      for (const b of bzOnEllipse(s)) {
        expect(b).toBeLessThan(0);
        if (s >= 2) expect(Math.abs(b)).toBeLessThan(0.2 * centre);
      }
    }
  });

  it("decays as a dipole far away: B_z → −μ0 I A / 4π d³, slope −3", () => {
    const d = logSpace(10, 1e3, 41);
    const bz = bzAlongRay(coil, I, vec3(0, 0, 0), vec3(0.6, 0.8, 0), d);
    const k = d.length - 1;
    expect(relErr(bz[k], planarLoopFarFieldBz(I, signedAreaXY(coil.points), d[k]))).toBeLessThan(1e-5);
    expect(localLogSlope(d, bz, k - 1)).toBeCloseTo(-3, 4);
  });
});
