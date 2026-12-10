import { describe, expect, it } from "vitest";
import { RequirementMetrics, aggregateInstances, geometricMean, quantile, scoreInstance, softScore, violation } from "./scoring";

const target: RequirementMetrics = {
  min_normalized_coil_to_coil_distance: 0.5,
  min_normalized_coil_to_plasma_distance: 0.6,
  max_normalized_coil_curvature: 4,
  max_normalized_field_error: 0.02,
  n_coils_per_half_period: 6,
};

describe("violation", () => {
  it("is zero on the right side of the target and relative on the wrong side", () => {
    expect(violation("lower_bound", 0.6, 0.5)).toBe(0);
    expect(violation("lower_bound", 0.45, 0.5)).toBeCloseTo(0.1, 14);
    expect(violation("upper_bound", 3, 4)).toBe(0);
    expect(violation("upper_bound", 5, 4)).toBeCloseTo(0.25, 14);
  });
  it("clamps tiny targets with the floor and makes non-finite values infinite", () => {
    expect(violation("upper_bound", 1e-6, 0)).toBeCloseTo(1, 12);
    expect(violation("upper_bound", NaN, 1)).toBe(Infinity);
  });
});

describe("soft score", () => {
  it("is 1 at no violation and 1/e at v = α (exponential), 0 at v = α (ramp)", () => {
    expect(softScore(0, 0.1)).toBe(1);
    expect(softScore(0.1, 0.1)).toBeCloseTo(Math.exp(-1), 14);
    expect(softScore(0.25, 0.25)).toBeCloseTo(Math.exp(-1), 14);
    expect(softScore(0.1, 0.1, "linear_ramp")).toBe(0);
    expect(softScore(Infinity, 0.1)).toBe(0);
  });
});

describe("instance score", () => {
  it("is 1 and strictly feasible when every target is met", () => {
    const s = scoreInstance(target, target);
    expect(s.aggregate).toBe(1);
    expect(s.strictlyFeasible).toBe(true);
  });
  it("is the geometric mean of exp(−v/α)", () => {
    // coil-to-coil 10% short (v = 0.1, α = 0.1), field error 25% over (v = 0.25, α = 0.25)
    const s = scoreInstance({ ...target, min_normalized_coil_to_coil_distance: 0.45, max_normalized_field_error: 0.025 }, target);
    expect(s.softScores.min_normalized_coil_to_coil_distance).toBeCloseTo(Math.exp(-1), 12);
    expect(s.softScores.max_normalized_field_error).toBeCloseTo(Math.exp(-1), 12);
    expect(s.aggregate).toBeCloseTo(Math.exp(-0.5), 12); // (e^-1 · e^-1 · 1 · 1)^(1/4)
    expect(s.strictlyFeasible).toBe(false);
  });
  it("tolerates a 0.1% violation as strictly feasible, not 0.2%", () => {
    expect(scoreInstance({ ...target, max_normalized_coil_curvature: 4 * 1.0009 }, target).strictlyFeasible).toBe(true);
    expect(scoreInstance({ ...target, max_normalized_coil_curvature: 4 * 1.002 }, target).strictlyFeasible).toBe(false);
  });
  it("is zero for the wrong coil count, however good the metrics", () => {
    const s = scoreInstance({ ...target, n_coils_per_half_period: 5 }, target);
    expect(s.aggregate).toBe(0);
    expect(s.wrongCoilCount).toBe(true);
  });
  it("geometric mean collapses on a zero", () => {
    expect(geometricMean([1, 1, 0, 1])).toBe(0);
  });
});

describe("eval-set aggregation", () => {
  it("matches numpy's linear quantile", () => {
    // numpy.quantile([0, .1, .4, .7, .9], .1) = 0 + 0.4·(0.1 − 0) = 0.04; median of 4 = mean of the middle two
    expect(quantile([0.1, 0.9, 0.4, 0, 0.7], 0.1)).toBeCloseTo(0.04, 14);
    expect(quantile([0.1, 0.9, 0.4, 0], 0.5)).toBeCloseTo(0.25, 14);
  });
  it("computes the five diagnostics", () => {
    const ok = scoreInstance(target, target);
    const bad = scoreInstance({ ...target, n_coils_per_half_period: 4 }, target);
    const a = aggregateInstances([ok, ok, ok, bad]);
    expect(a.mean).toBeCloseTo(0.75, 14);
    expect(a.median).toBe(1);
    expect(a.feasibility_rate_0p9).toBe(0.75);
    expect(a.strict_feasibility).toBe(0.75);
    expect(a.p10).toBeCloseTo(0.3, 14); // pos 0.3 between 0 and 1
  });
});
