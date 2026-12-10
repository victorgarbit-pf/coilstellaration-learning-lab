/** Every number quoted in Chapter 7's text, checked. */

import { describe, expect, it } from "vitest";
import { candidateCoils, coefficientRms, scoreCandidate, N_COILS, ROW, TARGET, BOUNDARY_ARRAYS } from "./challengeData";
import { COILSETS } from "../field-accuracy/accuracyData";

const S = (kind: Parameters<typeof scoreCandidate>[0], p: number) => scoreCandidate(kind, p).score;

describe("the example as a benchmark row", () => {
  it("has the labels and shapes the text quotes", () => {
    expect(ROW["benchmark/stratification"]).toBe("tight");
    expect(ROW["benchmark/variable_shape_track"]).toBe(true);
    expect(ROW["benchmark/fixed_shape_track"]).toBe(false);
    expect(N_COILS).toBe(6);
    expect(BOUNDARY_ARRAYS[0].values.length).toBe(5);
    expect(BOUNDARY_ARRAYS[0].values[0].length).toBe(9);
    expect(COILSETS.desc.data.coil_x_n[0].length).toBe(15);
  });
});

describe("scores (Step 7.2)", () => {
  it("refined scores 1 and is strictly feasible", () => {
    const s = S("refined", 1);
    expect(s.aggregate).toBeCloseTo(1, 6);
    expect(s.strictlyFeasible).toBe(true);
  });
  it("first guess: three targets met, field error 7.2× target, v = 6.21, S = 0.002", () => {
    const { measured, score } = scoreCandidate("first", 0);
    expect(score.violations.min_normalized_coil_to_coil_distance).toBe(0);
    expect(score.violations.min_normalized_coil_to_plasma_distance).toBe(0);
    expect(score.violations.max_normalized_coil_curvature).toBe(0);
    expect(measured.values.field_error / TARGET.max_normalized_field_error).toBeCloseTo(7.2, 1);
    expect(score.violations.max_normalized_field_error).toBeCloseTo(6.21, 2);
    expect(score.softScores.max_normalized_field_error).toBeGreaterThan(1e-11);
    expect(score.softScores.max_normalized_field_error).toBeLessThan(3e-11);
    expect(score.aggregate).toBeCloseTo(0.002, 3);
  });
  it("blend 0.9 misses only the field error (4.2%), S = 0.59; blend 1.1 misses all four, S = 0.69", () => {
    const a = scoreCandidate("blend", 0.9);
    expect(Object.values(a.score.violations).filter((v) => v > 1e-3)).toHaveLength(1);
    expect(a.measured.values.field_error).toBeCloseTo(0.042, 3);
    expect(a.score.aggregate).toBeCloseTo(0.59, 2);
    const b = S("blend", 1.1);
    expect(Object.values(b.violations).every((v) => v > 1e-3)).toBe(true);
    expect(b.aggregate).toBeCloseTo(0.69, 2);
    expect(b.strictlyFeasible).toBe(false);
  });
  it("scaled × 1.01: S = 0.77, not strictly feasible", () => {
    const s = S("scaled", 1.01);
    expect(s.aggregate).toBeCloseTo(0.77, 2);
    expect(s.strictlyFeasible).toBe(false);
  });
  it("the wrong coil count scores 0", () => {
    expect(scoreCandidate("refined", 1, N_COILS - 1).score.aggregate).toBe(0);
  });
});

describe("same coefficient error, different score (Step 7.4)", () => {
  it("× 0.99 and × 1.01 are equally far in coefficients but score differently", () => {
    const a = coefficientRms(candidateCoils("scaled", 0.99)), b = coefficientRms(candidateCoils("scaled", 1.01));
    expect(a).toBeCloseTo(b, 12);
    expect(S("scaled", 1.01).aggregate - S("scaled", 0.99).aggregate).toBeGreaterThan(0.15);
  });
  it("blends 0.9 and 1.1 likewise", () => {
    expect(coefficientRms(candidateCoils("blend", 0.9))).toBeCloseTo(coefficientRms(candidateCoils("blend", 1.1)), 12);
    expect(S("blend", 1.1).aggregate - S("blend", 0.9).aggregate).toBeGreaterThan(0.05);
  });
  it("× 0.99 breaks coil-to-plasma and curvature; × 1.01 breaks coil-to-coil", () => {
    const a = S("scaled", 0.99).violations, b = S("scaled", 1.01).violations;
    expect(a.min_normalized_coil_to_plasma_distance).toBeGreaterThan(1e-3);
    expect(a.max_normalized_coil_curvature).toBeGreaterThan(1e-3);
    expect(b.min_normalized_coil_to_coil_distance).toBeGreaterThan(1e-3);
  });
});
