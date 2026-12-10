/**
 * The numbers Chapter 4's text states, recomputed: the stored coilsets' metrics equal the
 * exported ones (so the refined coilset sits on every benchmark target), and the claims about
 * blending (Step 4.3) and scaling (Step 4.2) hold.
 */
import { describe, expect, it } from "vitest";
import example from "../../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { COILSETS, METRIC, METRICS, STRICT_TOLERANCE, blendedCoils, measure, measuredStored, scaledCoils, violation } from "./constraintData";

const failing = (v: Record<string, number>) => METRICS.filter((m) => violation(m, v[m.key]) > STRICT_TOLERANCE).map((m) => m.key);

describe("Chapter 4 metrics", () => {
  it("the stored coilsets give the exported values; the refined one meets every target", () => {
    for (const key of ["regcoil", "desc"] as const) {
      const v = measuredStored(key).values, e = example.metrics[key];
      expect(v.coil_to_coil).toBeCloseTo(Math.min(...e.normalized_coil_to_coil_min_distances), 8);
      expect(v.coil_to_plasma).toBeCloseTo(Math.min(...e.normalized_coil_to_plasma_min_distances), 8);
      expect(v.curvature).toBeCloseTo(Math.max(...e.coil_curvatures.flat().map(Math.abs)) * e.minor_radius, 5);
      expect(v.field_error).toBeCloseTo(Math.max(...e.normalized_field_error), 5);
    }
    expect(failing(measuredStored("desc").values)).toEqual([]);
    expect(failing(measuredStored("regcoil").values)).toEqual(["field_error"]);
  }, 60_000);

  it("blending: t = 0 and 1 are the stored coilsets; past 1 the error rises and all geometry fails", () => {
    const at = (t: number) => measure(blendedCoils(t)).values;
    expect(at(0).field_error).toBeCloseTo(measuredStored("regcoil").values.field_error, 10);
    expect(at(1).field_error).toBeCloseTo(measuredStored("desc").values.field_error, 10);
    const v11 = at(1.1);
    expect(v11.field_error).toBeGreaterThan(measuredStored("desc").values.field_error);
    expect(v11.field_error).toBeCloseTo(0.0286, 4);
    expect(v11.curvature).toBeCloseTo(4.15, 2);
    expect(failing(v11)).toEqual(["coil_to_coil", "coil_to_plasma", "curvature", "field_error"]);
    expect(failing(at(1.05)).length).toBe(4);
  }, 60_000);

  it("scaling the refined coils by 1% either way breaks a target and raises the field error", () => {
    const base = measuredStored("desc").values.field_error;
    const small = measure(scaledCoils(COILSETS.desc.data, 0.99)).values, big = measure(scaledCoils(COILSETS.desc.data, 1.01)).values;
    expect(failing(small)).toContain("coil_to_plasma");
    expect(failing(big)).toContain("coil_to_coil");
    expect(small.field_error).toBeGreaterThan(base);
    expect(big.field_error).toBeGreaterThan(base);
    expect(METRIC.curvature.bound).toBe("max");
  }, 60_000);
});
