/**
 * Chapter 7's data: the curated example seen as one benchmark row, and the scoring of the
 * coilsets met so far against its targets (benchmark/scoring.ts, Chapter 4's metrics).
 */

import { CoilsetData } from "../../physics/coilset";
import { RequirementField, RequirementMetrics, scoreInstance } from "../../benchmark/scoring";
import { COILSETS, GENERATION_REQUIREMENTS, METRIC, MetricKey, Measured, blendedCoils, measure, measuredStored, scaledCoils } from "../constraints/constraintData";
import { BOUNDARY, IDS } from "../field-accuracy/accuracyData";
import example from "../../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";

export { BOUNDARY, IDS };
export const ROW = example.results_row;

export const FIELD_OF: Record<MetricKey, RequirementField> = {
  coil_to_coil: "min_normalized_coil_to_coil_distance",
  coil_to_plasma: "min_normalized_coil_to_plasma_distance",
  curvature: "max_normalized_coil_curvature",
  field_error: "max_normalized_field_error",
};
export const KEYS: MetricKey[] = ["coil_to_coil", "coil_to_plasma", "curvature", "field_error"];

export const N_COILS = GENERATION_REQUIREMENTS.n_coils_per_half_period;

/** This row's `RequirementMetrics` (the refined coilset's own metrics; Chapter 4). */
export const TARGET: RequirementMetrics = {
  min_normalized_coil_to_coil_distance: METRIC.coil_to_coil.target,
  min_normalized_coil_to_plasma_distance: METRIC.coil_to_plasma.target,
  max_normalized_coil_curvature: METRIC.curvature.target,
  max_normalized_field_error: METRIC.field_error.target,
  n_coils_per_half_period: N_COILS,
};

export function asRequirementMetrics(values: Record<MetricKey, number>, nCoils: number): RequirementMetrics {
  return {
    min_normalized_coil_to_coil_distance: values.coil_to_coil,
    min_normalized_coil_to_plasma_distance: values.coil_to_plasma,
    max_normalized_coil_curvature: values.curvature,
    max_normalized_field_error: values.field_error,
    n_coils_per_half_period: nCoils,
  };
}

export type CandidateKind = "first" | "refined" | "blend" | "scaled";

/** A candidate prediction: one of the coilsets of Chapters 3–4. */
export function candidateCoils(kind: CandidateKind, p: number): CoilsetData {
  if (kind === "first") return COILSETS.regcoil.data;
  if (kind === "refined") return COILSETS.desc.data;
  if (kind === "blend") return blendedCoils(p);
  return scaledCoils(COILSETS.desc.data, p);
}

const cache = new Map<string, Measured>();
export function measuredCandidate(kind: CandidateKind, p: number): Measured {
  if (kind === "first" || (kind === "blend" && p === 0)) return measuredStored("regcoil");
  if (kind === "refined" || (kind === "blend" && p === 1) || (kind === "scaled" && p === 1)) return measuredStored("desc");
  const key = `${kind}:${p}`;
  let m = cache.get(key);
  if (!m) {
    m = measure(candidateCoils(kind, p));
    cache.set(key, m);
  }
  return m;
}

export function scoreCandidate(kind: CandidateKind, p: number, nCoils = N_COILS) {
  const m = measuredCandidate(kind, p);
  return { measured: m, score: scoreInstance(asRequirementMetrics(m.values, nCoils), TARGET) };
}

/** The example's boundary arrays as the ONNX contract names them. */
export const BOUNDARY_ARRAYS = [
  { name: "boundary_r_cos", values: BOUNDARY.r_cos as number[][] },
  { name: "boundary_z_sin", values: BOUNDARY.z_sin as number[][] },
];

/**
 * Root-mean-square difference [m] between a coilset's Fourier coefficients and the refined
 * coilset's (all coils, x, y and z, zero-padded to the same order): what a coefficient
 * MSE loss sees, as a length.
 */
export function coefficientRms(cs: CoilsetData): number {
  const B = COILSETS.desc.data;
  const N = Math.max((cs.coil_x_n[0].length - 1) / 2, (B.coil_x_n[0].length - 1) / 2);
  const pad = (c: number[]) => {
    const M = (c.length - 1) / 2, z = new Array(N - M).fill(0);
    return [...z, ...c, ...z];
  };
  let s = 0, n = 0;
  for (const k of ["coil_x_n", "coil_y_n", "coil_z_n"] as const) {
    cs[k].forEach((row, i) => {
      const p = pad(row), q = pad(B[k][i]);
      p.forEach((v, j) => {
        s += (v - q[j]) ** 2;
        n++;
      });
    });
  }
  return Math.sqrt(s / n);
}
