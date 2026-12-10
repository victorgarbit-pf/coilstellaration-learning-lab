/**
 * CoilStellaration's soft-feasibility scoring, line for line from
 * src/coilstellaration/benchmark/scoring.py and scoring_types.py (commit c60811b):
 *
 * 1. violation  v = max(0, (g − τ)/max(|τ|, floor))  for an upper bound,
 *               v = max(0, (τ − g)/max(|τ|, floor))  for a lower bound; non-finite → ∞
 * 2. soft score s = exp(−v/α)  (or the linear ramp max(0, 1 − v/α))
 * 3. instance   S = geometric mean of the four s (0 if any s = 0)
 * 4. eval set   mean, median, p10, share with S ≥ 0.9, share strictly feasible (every v ≤ 1e-3)
 *
 * A prediction with the wrong number of coils per half period scores 0 (score_eval_data).
 * Pure: no React, no DOM.
 */

export type Direction = "lower_bound" | "upper_bound";

/** `REQUIREMENT_METRIC_DIRECTIONS`; this order is the canonical order of all outputs. */
export const DIRECTIONS: Record<RequirementField, Direction> = {
  min_normalized_coil_to_coil_distance: "lower_bound",
  min_normalized_coil_to_plasma_distance: "lower_bound",
  max_normalized_coil_curvature: "upper_bound",
  max_normalized_field_error: "upper_bound",
};

export type RequirementField =
  | "min_normalized_coil_to_coil_distance"
  | "min_normalized_coil_to_plasma_distance"
  | "max_normalized_coil_curvature"
  | "max_normalized_field_error";

export const FIELDS = Object.keys(DIRECTIONS) as RequirementField[];

/** `RequirementMetrics`: the four scalars plus the coil count. */
export type RequirementMetrics = Record<RequirementField, number> & { n_coils_per_half_period: number };

/** Default `ScoringSettings`. */
export const SETTINGS = {
  soft_score: "exponential" as "exponential" | "linear_ramp",
  tolerances: {
    min_normalized_coil_to_coil_distance: 0.1,
    min_normalized_coil_to_plasma_distance: 0.1,
    max_normalized_coil_curvature: 0.1,
    max_normalized_field_error: 0.25,
  } as Record<RequirementField, number>,
  target_floor: 1e-6,
  strict_feasibility_tolerance: 1e-3,
};
export type Settings = typeof SETTINGS;

export interface InstanceScore {
  violations: Record<RequirementField, number>;
  softScores: Record<RequirementField, number>;
  strictlyFeasible: boolean;
  /** S: geometric mean of the soft scores. */
  aggregate: number;
  /** True if the coil count was wrong (everything zeroed). */
  wrongCoilCount: boolean;
}

export function violation(direction: Direction, g: number, tau: number, floor = SETTINGS.target_floor): number {
  if (!Number.isFinite(g) || !Number.isFinite(tau)) return Infinity;
  const d = Math.max(Math.abs(tau), floor);
  return Math.max(0, direction === "upper_bound" ? (g - tau) / d : (tau - g) / d);
}

export function softScore(v: number, alpha: number, kind: Settings["soft_score"] = "exponential"): number {
  return kind === "exponential" ? Math.exp(-v / alpha) : Math.max(0, 1 - v / alpha);
}

export function geometricMean(values: number[]): number {
  if (values.some((v) => v <= 0)) return 0;
  return Math.exp(values.reduce((s, v) => s + Math.log(v), 0) / values.length);
}

/** `score_eval_data`: score one prediction's achieved metrics against the row's targets. */
export function scoreInstance(achieved: RequirementMetrics, target: RequirementMetrics, settings: Settings = SETTINGS): InstanceScore {
  if (Math.trunc(achieved.n_coils_per_half_period) !== Math.trunc(target.n_coils_per_half_period)) {
    const inf = Object.fromEntries(FIELDS.map((f) => [f, Infinity])) as Record<RequirementField, number>;
    const zero = Object.fromEntries(FIELDS.map((f) => [f, 0])) as Record<RequirementField, number>;
    return { violations: inf, softScores: zero, strictlyFeasible: false, aggregate: 0, wrongCoilCount: true };
  }
  const violations = {} as Record<RequirementField, number>;
  const softScores = {} as Record<RequirementField, number>;
  for (const f of FIELDS) {
    violations[f] = violation(DIRECTIONS[f], achieved[f], target[f], settings.target_floor);
    softScores[f] = softScore(violations[f], settings.tolerances[f], settings.soft_score);
  }
  return {
    violations,
    softScores,
    strictlyFeasible: FIELDS.every((f) => violations[f] <= settings.strict_feasibility_tolerance),
    aggregate: geometricMean(FIELDS.map((f) => softScores[f])),
    wrongCoilCount: false,
  };
}

/** numpy.quantile with the default "linear" method. */
export function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const i = Math.floor(pos), f = pos - i;
  return i + 1 < s.length ? s[i] + f * (s[i + 1] - s[i]) : s[i];
}

/** `aggregate_instances`: the five diagnostics over an eval set. */
export function aggregateInstances(scores: InstanceScore[]) {
  const a = scores.map((s) => s.aggregate);
  return {
    mean: a.reduce((x, y) => x + y, 0) / a.length,
    median: quantile(a, 0.5),
    p10: quantile(a, 0.1),
    feasibility_rate_0p9: a.filter((v) => v >= 0.9).length / a.length,
    strict_feasibility: scores.filter((s) => s.strictlyFeasible).length / scores.length,
  };
}
