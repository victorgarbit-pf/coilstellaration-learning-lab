/** The DESC re-run export, cross-checked against this app's own metrics, and Chapter 6's quoted claims. */

import { describe, expect, it } from "vitest";
import { measure } from "../constraints/constraintData";
import { BOUNDS, DATASET, FINAL, H, START, STEPS, coilsetAt } from "./descData";

describe("DESC re-run", () => {
  it("records real states only: increasing step numbers, 0 to 40, step 20 dropped", () => {
    const n = STEPS.map((s) => s.step);
    expect(n[0]).toBe(0);
    expect(n[n.length - 1]).toBe(40);
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThan(n[i - 1]);
    expect(n).not.toContain(20);
  });
  it("objective = length term + quadratic-flux term", () => {
    for (const s of STEPS) expect(s.objective.total).toBeCloseTo(s.objective.length_term + s.objective.quadratic_flux_term, 8);
  });
  it("this app's metrics equal CoilStellaration's at the start, middle and end", () => {
    for (const k of [0, 20, STEPS.length - 1]) {
      const m = measure(coilsetAt(k)).values, s = STEPS[k].metrics;
      expect(m.field_error).toBeCloseTo(s.max_normalized_field_error, 5);
      expect(m.coil_to_coil).toBeCloseTo(s.min_normalized_coil_to_coil_distance, 5);
      expect(m.coil_to_plasma).toBeCloseTo(s.min_normalized_coil_to_plasma_distance, 5);
      expect(m.curvature).toBeCloseTo(s.max_normalized_coil_curvature, 4);
    }
  }, 60000);
  it("the claims of Step 6.2", () => {
    const o = STEPS.map((s) => s.objective.total);
    const at = (step: number) => STEPS.findIndex((s) => s.step === step);
    expect(o[0] / o[at(10)]).toBeGreaterThan(4.5); // fivefold by step 10
    expect(o[0] / o[at(10)]).toBeLessThan(5.5);
    expect(o[0] / o[o.length - 1]).toBeGreaterThan(10); // tenfold by step 40
    expect(STEPS[at(10)].objective.length_term).toBeGreaterThan(STEPS[0].objective.length_term); // length grows
    const fe = STEPS.map((s) => s.metrics.max_normalized_field_error);
    for (let i = 1; i <= 4; i++) expect(fe[at(i)]).toBeGreaterThan(fe[0]); // rises over steps 1–4
    expect(STEPS[STEPS.length - 1].metrics.max_normalized_coil_curvature).toBeGreaterThan(BOUNDS.curvature);
  });
  it("the claims of Step 6.3", () => {
    expect(H.solve_results.n_iterations).toBe(40);
    expect(FINAL.max_normalized_field_error / DATASET.max_normalized_field_error).toBeCloseTo(2.5, 1);
    expect(START.max_normalized_field_error).toBeCloseTo(STEPS[0].metrics.max_normalized_field_error, 9);
    expect(H.comparison_with_dataset.coefficients_and_geometry.max_hausdorff_distance_normalized).toBeLessThan(H.comparison_with_dataset.warm_start_vs_dataset.max_hausdorff_distance_normalized);
  });
});
