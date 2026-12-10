import { describe, expect, it } from "vitest";
import { BEAN_FOURIER } from "../data/beanTarget";
import { COIL_TARGETS } from "../data/coilTargets";
import { normalize } from "../visualization/colormap";
import { createFieldFit, fieldMismatch, makeFieldTarget } from "./fieldMatch";
import { ellipseVertices } from "./filament";
import { samplePlanarSeries } from "./fourierCurve";
import { vec3 } from "./vector3";

const grid = { xMin: -1, xMax: 1, yMin: -1, yMax: 1, nx: 41, ny: 41 };
const transform = (b: number) => normalize(b, { mode: "symlog", vMax: 2e-3, linThreshold: 2e-5 });
const bean = { points: samplePlanarSeries(BEAN_FOURIER.u, BEAN_FOURIER.v, 192), closed: true };
const target = makeFieldTarget(bean, 500, grid, transform, 0.05);
const circle = { points: ellipseVertices(0.5, 0.5, 8), closed: true };

describe("fieldMismatch", () => {
  it("is 0 for the target coil itself and lies in (0, 1] otherwise", () => {
    expect(fieldMismatch(bean, 500, target)).toBe(0);
    const m = fieldMismatch(circle, 500, target);
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThanOrEqual(1);
  });

  it("with the right shape but reversed current, is worse than a plain circle with the right current", () => {
    expect(fieldMismatch(bean, -500, target)).toBeGreaterThan(fieldMismatch(circle, 500, target));
  });

  it("changes smoothly as a node crosses the target coil (no jumps for the optimizer)", () => {
    // Slide one node of the circle across the bean's right side (x ≈ 0.43 at y = 0.15) in 1 mm
    // steps, crossing grid nodes too (spacing 5 cm).
    const at = (x: number) => fieldMismatch({ points: circle.points.map((p, i) => (i === 0 ? vec3(x, 0.15, 0) : p)), closed: true }, 500, target);
    let worst = 0;
    for (let x = 0.3; x < 0.6; x += 0.001) worst = Math.max(worst, Math.abs(at(x + 0.001) - at(x)));
    expect(worst).toBeLessThan(2e-3);
  });

  it("stays finite with a node exactly on a grid node (the starting circle's vertices are)", () => {
    expect(Number.isFinite(fieldMismatch(circle, 500, target))).toBe(true);
  });
});

describe("createFieldFit", () => {
  const coils = {
    "the bean (Step 3.1's target)": bean,
    "real coil 1, flattened": { points: COIL_TARGETS[0].outline.map(([x, y]) => vec3(x, y, 0)), closed: true },
  };
  it.each(Object.keys(coils) as (keyof typeof coils)[])("moves 8 nodes from the starting circle to under 1%% for %s, never increasing the loss", (name) => {
    const t = makeFieldTarget(coils[name], 500, grid, transform, 0.05);
    const fit = createFieldFit(circle.points, { current: 500, target: t, box: 0.95 });
    const r = fit.step(300);
    for (let i = 1; i < r.losses.length; i++) expect(r.losses[i]).toBeLessThanOrEqual(r.losses[i - 1]);
    expect(r.loss).toBeLessThan(0.01);
  }, 60000);
});
