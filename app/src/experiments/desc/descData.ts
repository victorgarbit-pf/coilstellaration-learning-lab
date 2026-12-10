/**
 * Chapter 6's data: a real re-run of CoilStellaration's DESC refinement for the curated
 * example (scientific-data/export_desc_history.py → desc_history_DPT3MjzMbmJw5VV2mUrWrmQ.json).
 * The coilset after each accepted optimizer step, with DESC's objective parts, constraint
 * values and CoilStellaration's metrics. 40 of the 41 recorded states (step 20 dropped by even
 * subsampling); nothing is interpolated. The re-run stops at 40 iterations (CoilStellaration's
 * default is 500), so it does not reach the dataset's refined coilset; Step 6.3 says so.
 */

import hist from "../../data/desc_history_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { CoilsetData } from "../../physics/coilset";

export const H = hist;
export const STEPS = hist.steps;
export const LAMBDA = hist.settings.objective_lambda;
export const A = hist.minor_radius_m;
export const BOUNDS = {
  coilCoil: hist.settings.requirements.normalized_min_coil_to_coil_distance,
  coilPlasma: hist.settings.requirements.normalized_min_coil_plasma_distance,
  curvature: hist.settings.requirements.normalized_max_coil_curvature,
};
export const DATASET = hist.comparison_with_dataset.metrics.dataset_desc;
export const FINAL = hist.comparison_with_dataset.metrics.rerun_final;
export const START = hist.comparison_with_dataset.metrics.start_regcoil;

/** The coilset after recorded step index k (0…STEPS.length−1), as the optimizer left it. */
export function coilsetAt(k: number): CoilsetData {
  const c = STEPS[k].coilset;
  return { ...c, n_field_periods: hist.n_field_periods, is_stellarator_symmetric: hist.is_stellarator_symmetric };
}
