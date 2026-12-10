import { describe, expect, it } from "vitest";
import { COIL_TARGETS } from "../data/coilTargets";
import { fourierSeries, padModes, reverseSeries, samplePlanarSeries, truncateModes } from "./fourierCurve";
import { closedCurveGap, createSeriesFit } from "./shapeMatch";
import { vec3 } from "./vector3";

describe("Fourier series helpers", () => {
  const c = [0.3, -0.2, 1.5, 0.7, 0.1]; // N = 2

  it("truncates and pads around the constant term", () => {
    expect(truncateModes(c, 1)).toEqual([-0.2, 1.5, 0.7]);
    expect(padModes(truncateModes(c, 1), 2)).toEqual([0, -0.2, 1.5, 0.7, 0]);
    expect(truncateModes(c, 5)).toEqual(c);
  });

  it("reverses the direction of travel: f(−s) = reversed series at s", () => {
    for (const s of [0.1, 1.3, 4]) expect(fourierSeries(reverseSeries(c), s)).toBeCloseTo(fourierSeries(c, -s), 14);
  });
});

describe("2D Fourier outlines of the real coils", () => {
  it("reproduce the projected sample outlines exactly (projection is linear)", () => {
    for (const t of COIL_TARGETS) {
      const pts = samplePlanarSeries(t.fourier.u, t.fourier.v, 512);
      const outline = t.outline.map(([x, y]) => vec3(x, y, 0));
      expect(closedCurveGap(pts, outline)).toBeLessThan(2e-4); // limited by the 256-point outline
    }
  });

  it("converge as modes are added", () => {
    for (const t of COIL_TARGETS) {
      const outline = t.outline.map(([x, y]) => vec3(x, y, 0));
      const gaps = [1, 2, 3, 4, 6].map((N) =>
        closedCurveGap(samplePlanarSeries(truncateModes(t.fourier.u, N), truncateModes(t.fourier.v, N), 256), outline),
      );
      for (let k = 1; k < gaps.length; k++) expect(gaps[k]).toBeLessThanOrEqual(gaps[k - 1] + 1e-4);
      // Step 2.3's 1 cm threshold needs at least 3 modes for every coil (measured: 1.2–3.7 cm
      // for N ≤ 2, ≤ 0.75 cm for N = 3).
      expect(gaps[1]).toBeGreaterThan(0.01);
      expect(gaps[2]).toBeLessThan(0.01);
    }
  });
});

describe("createSeriesFit (Step 2.3's Fit button)", () => {
  it("fits real coil 1 from a plain circle to under 1 cm with N = 3", () => {
    const t = COIL_TARGETS[0];
    const target = t.outline.map(([x, y]) => vec3(x, y, 0));
    const u = [0, 0, 0, 0, 0.5, 0, 0], v = [0, 0, 0.5, 0, 0, 0, 0]; // N = 3 circle
    const fit = createSeriesFit(u, v, target);
    let r = fit.step(0);
    for (let k = 0; k < 150 && !r.converged; k++) r = fit.step(3);
    expect(r.loss).toBeLessThan(0.01);
  });
});
