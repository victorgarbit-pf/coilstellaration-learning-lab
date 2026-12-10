/** Every number quoted in Chapter 5's text, checked against the REGCOIL export. */

import { describe, expect, it } from "vitest";
import { CHOSEN, G, LS, MINOR_RADIUS, N_STORED, NFP, NT, NZ, RC, SEPARATION, SOLVE_ORDER, TARGET_K, contourCurves, contourPaths, windingSurfaceView } from "./regcoilData";

describe("Chapter 5 numbers", () => {
  it("winding surface 11.3 cm out, 0.708 minor radii", () => {
    expect(SEPARATION).toBeCloseTo(0.1126, 4);
    expect(SEPARATION / MINOR_RADIUS).toBeCloseTo(RC.settings.requirements.regcoil_winding_surface_plasma_distance, 9);
  });
  it("chosen solve: about 8% of the field, 2.14 MA/m = target", () => {
    expect(Math.round((100 * LS.max_Bnormal_T[CHOSEN]) / RC.net_currents.B_axis_estimate_T)).toBe(8);
    expect(LS.max_K_A_per_m[CHOSEN] / TARGET_K).toBeCloseTo(1, 5);
    expect(TARGET_K).toBeCloseTo(G / (36 * RC.settings.requirements.normalized_min_coil_to_coil_distance * MINOR_RADIUS), 0);
  });
  it("extremes: λ = 0 crowds to 7.8 MA/m with tiny B·n; λ → ∞ leaves a third of the field as B·n", () => {
    expect(LS.lambda[1]).toBe(0);
    expect(LS.max_K_A_per_m[1] / 1e6).toBeCloseTo(7.76, 2);
    expect(LS.max_Bnormal_T[1]).toBeLessThan(2e-4);
    expect(LS.lambda[0]).toBeGreaterThan(1e100);
    const third = LS.max_Bnormal_T[0] / RC.net_currents.B_axis_estimate_T;
    expect(third).toBeGreaterThan(0.28);
    expect(third).toBeLessThan(0.38);
  });
  it("solve list is sorted by λ and contains the chosen one", () => {
    const ls = SOLVE_ORDER.map((s) => LS.lambda[s.index]);
    for (let k = 1; k < ls.length; k++) expect(ls[k]).toBeGreaterThan(ls[k - 1]);
    expect(SOLVE_ORDER.some((s) => s.index === CHOSEN)).toBe(true);
  });
  it("36 coils of G/36 = 153.3 kA, scaled to 313.5 kA; fits within 5.1 mm; matches the dataset to 0.25 µm", () => {
    expect(2 * N_STORED * NFP).toBe(36);
    expect(RC.contours.coil_current_before_scaling_A / 1e3).toBeCloseTo(153.3, 1);
    expect(RC.coils.currents_A_after_scaling[0] / 1e3).toBeCloseTo(313.5, 1);
    expect(Math.max(...RC.coils.max_distance_coil_to_its_contour_m)).toBeLessThan(5.1e-3);
    expect(RC.coils.comparison_with_dataset_coilset.max_abs_coefficient_difference_m).toBeLessThan(2.5e-7);
  });
  it("drawing helpers have the right sizes", () => {
    expect(windingSurfaceView(null).positions).toHaveLength(NT * NZ * NFP);
    expect(contourCurves()).toHaveLength(12 * NFP);
    expect(contourPaths().every((c) => c.pieces.length > 0)).toBe(true);
  });
});
