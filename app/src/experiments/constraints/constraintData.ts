/**
 * Chapter 4's shared data: the four benchmark metrics of a coilset, computed on
 * CoilStellaration's own grids, and the benchmark targets for the curated example.
 *
 * Targets. The benchmark gives a model the boundary and a `RequirementMetrics` (types.py
 * lines 435–465). For each row these four numbers are read from the reference (DESC) coilset's
 * own metrics: data_utils.py `REQUIREMENT_METRICS_COLUMNS` (lines 45–51, "desc_metrics/…")
 * and `row_to_requirement_metrics` (line 579 builds every EvalData with it). So the refined
 * coilset meets them exactly, by construction. Directions (scoring_types.py
 * `REQUIREMENT_METRIC_DIRECTIONS`): distances are lower bounds, curvature and field error
 * upper bounds.
 */

import example from "../../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { CoilsetData, ExpandedCoil, expandCoilset } from "../../physics/coilset";
import { COIL_EVAL_POINTS, ClosestPair, SampledBoundary, coilCurvatures, coilToCoilMin, coilToPlasmaMin, maxAbsCurvature } from "../../physics/constraints";
import { quadratureCoils, quadratureNormalField } from "../../physics/fourierField";
import { NormalField, SurfacePoint, surfaceGrid } from "../../physics/surface";
import { BOUNDARY, COILSETS, CoilsetKey, MINOR_RADIUS, NFP, PERIOD_POINTS } from "../field-accuracy/accuracyData";

export { BOUNDARY, COILSETS, MINOR_RADIUS, NFP };
export type { CoilsetKey };

export type MetricKey = "coil_to_coil" | "coil_to_plasma" | "curvature" | "field_error";

export interface MetricInfo {
  key: MetricKey;
  /** CoilStellaration `RequirementMetrics` field. */
  field: string;
  label: string;
  /** "min": the value must stay above the target; "max": below. */
  bound: "min" | "max";
  target: number;
  format: (v: number) => string;
}

const desc = example.metrics.desc;
const fmt = (v: number) => v.toFixed(3);
const pctFmt = (v: number) => `${(100 * v).toFixed(2)}%`;

export const METRICS: MetricInfo[] = [
  { key: "coil_to_coil", field: "min_normalized_coil_to_coil_distance", label: "Coil-to-coil distance (normalized)", bound: "min", target: Math.min(...desc.normalized_coil_to_coil_min_distances), format: fmt },
  { key: "coil_to_plasma", field: "min_normalized_coil_to_plasma_distance", label: "Coil-to-plasma distance (normalized)", bound: "min", target: Math.min(...desc.normalized_coil_to_plasma_min_distances), format: fmt },
  { key: "curvature", field: "max_normalized_coil_curvature", label: "Curvature (normalized)", bound: "max", target: Math.max(...desc.coil_curvatures.flat().map(Math.abs)) * desc.minor_radius, format: fmt },
  { key: "field_error", field: "max_normalized_field_error", label: "Field error |B·n|/|B|", bound: "max", target: Math.max(...desc.normalized_field_error), format: pctFmt },
];
export const METRIC: Record<MetricKey, MetricInfo> = Object.fromEntries(METRICS.map((m) => [m.key, m])) as Record<MetricKey, MetricInfo>;

/** The requirements the dataset's REGCOIL and DESC runs were given (not the benchmark targets). */
export const GENERATION_REQUIREMENTS = example.requirements;

/** Does `value` meet metric m's target? CoilStellaration counts ≤ 0.1% relative violation as feasible. */
export function violation(m: MetricInfo, value: number): number {
  const v = m.bound === "min" ? (m.target - value) / Math.abs(m.target) : (value - m.target) / Math.abs(m.target);
  return Math.max(0, v);
}
export const STRICT_TOLERANCE = 1e-3; // scoring_types.py strict_feasibility_tolerance

/** Boundary sampled as DESC LinearGrid(M=80, N=80, NFP, sym=False), all periods (coil-to-plasma). */
let distanceGrid: SampledBoundary | null = null;
export function plasmaDistanceGrid(): SampledBoundary {
  if (!distanceGrid) {
    const nT = 161, nP = 161 * NFP;
    distanceGrid = {
      points: surfaceGrid(BOUNDARY, Array.from({ length: nT }, (_, j) => (2 * Math.PI * j) / nT), Array.from({ length: nP }, (_, i) => (2 * Math.PI * i) / nP)).map((p) => p.position),
      nTheta: nT,
      nPhi: nP,
    };
  }
  return distanceGrid;
}

/** Boundary points of CoilStellaration's field-error grid (81 θ over half a turn × 161 φ; θ_DESC = −θ). */
let errorGrid: SurfacePoint[] | null = null;
function fieldErrorGrid(): SurfacePoint[] {
  if (!errorGrid) {
    const g = desc.surface_grid;
    errorGrid = surfaceGrid(
      BOUNDARY,
      Array.from({ length: g.n_theta }, (_, j) => -((j + 0.5) * Math.PI) / g.n_theta),
      Array.from({ length: g.n_zeta }, (_, i) => (i * 2 * Math.PI) / (NFP * g.n_zeta)),
    );
  }
  return errorGrid;
}

/** Quadrature points per coil for the field (agrees with the export to 1e-5, fourierField.test.ts). */
const FIELD_POINTS = 64;

export interface Measured {
  coils: ExpandedCoil[];
  /** Signed curvature [1/m], [stored coil][k] on s_k = 2πk/401. */
  curvatures: number[][];
  /** Closest other coil, for each coil of the first field period (12 here). */
  coilToCoil: ClosestPair[];
  /** Closest boundary point, for each coil of the first field period. */
  coilToPlasma: ClosestPair[];
  values: Record<MetricKey, number>;
}

/** The four metrics of a coilset, as CoilStellaration computes them (each tested against its export). */
export function measureGeometry(cs: CoilsetData): Omit<Measured, "values"> & { values: Omit<Record<MetricKey, number>, "field_error"> } {
  const coils = expandCoilset(cs, COIL_EVAL_POINTS);
  const perPeriod = coils.length / NFP;
  const curvatures = coilCurvatures(cs);
  const coilToCoil = coilToCoilMin(coils, perPeriod);
  const coilToPlasma = coilToPlasmaMin(coils, perPeriod, plasmaDistanceGrid());
  const a = MINOR_RADIUS;
  return {
    coils,
    curvatures,
    coilToCoil,
    coilToPlasma,
    values: {
      coil_to_coil: Math.min(...coilToCoil.map((p) => p.distance)) / a,
      coil_to_plasma: Math.min(...coilToPlasma.map((p) => p.distance)) / a,
      curvature: maxAbsCurvature(curvatures) * a,
    },
  };
}

/** Max |B·n|/|B| on CoilStellaration's grid. */
export function maxFieldError(cs: CoilsetData): number {
  const f = quadratureNormalField(quadratureCoils(cs, FIELD_POINTS), fieldErrorGrid());
  let m = 0;
  for (let k = 0; k < f.bn.length; k++) m = Math.max(m, Math.abs(f.bn[k]) / f.bmag[k]);
  return m;
}

/** B·n on Chapter 3's display grid (one field period), for colouring the boundary. */
export function displayField(cs: CoilsetData): NormalField {
  return quadratureNormalField(quadratureCoils(cs, FIELD_POINTS), PERIOD_POINTS);
}

export function measure(cs: CoilsetData): Measured {
  const g = measureGeometry(cs);
  return { ...g, values: { ...g.values, field_error: maxFieldError(cs) } };
}

const cache = new Map<CoilsetKey, Measured>();
export function measuredStored(key: CoilsetKey): Measured {
  let m = cache.get(key);
  if (!m) {
    m = measure(COILSETS[key].data);
    cache.set(key, m);
  }
  return m;
}

/** Each stored coil scaled by k about its own centre (the constant Fourier terms). */
export function scaledCoils(cs: CoilsetData, k: number): CoilsetData {
  const N = (cs.coil_x_n[0].length - 1) / 2;
  const S = (A: number[][]) => A.map((r) => r.map((v, j) => (j === N ? v : v * k)));
  return { ...cs, coil_x_n: S(cs.coil_x_n), coil_y_n: S(cs.coil_y_n), coil_z_n: S(cs.coil_z_n) };
}

/**
 * (1 − t)·first guess + t·refined, coefficient by coefficient (and current by current):
 * a straight line between the two coilsets, extended past t = 1. Not the optimizer's path.
 */
export function blendedCoils(t: number): CoilsetData {
  const A = COILSETS.regcoil.data, B = COILSETS.desc.data;
  const N = Math.max((A.coil_x_n[0].length - 1) / 2, (B.coil_x_n[0].length - 1) / 2);
  const pad = (c: number[]) => {
    const M = (c.length - 1) / 2, z = new Array(N - M).fill(0);
    return [...z, ...c, ...z];
  };
  const L = (P: number[][], Q: number[][]) => P.map((r, i) => {
    const p = pad(r), q = pad(Q[i]);
    return p.map((v, j) => (1 - t) * v + t * q[j]);
  });
  return {
    ...B,
    coil_x_n: L(A.coil_x_n, B.coil_x_n),
    coil_y_n: L(A.coil_y_n, B.coil_y_n),
    coil_z_n: L(A.coil_z_n, B.coil_z_n),
    currents: A.currents.map((c, i) => (1 - t) * c + t * B.currents[i]),
  };
}

const curvCache = new Map<CoilsetKey, { coils: ExpandedCoil[]; curvatures: number[][] }>();
/** Coils and curvatures only (cheap: Step 4.1 needs no distances or field). */
export function storedCurvatures(key: CoilsetKey): { coils: ExpandedCoil[]; curvatures: number[][] } {
  let c = curvCache.get(key);
  if (!c) {
    c = { coils: expandCoilset(COILSETS[key].data, COIL_EVAL_POINTS), curvatures: coilCurvatures(COILSETS[key].data) };
    curvCache.set(key, c);
  }
  return c;
}

/** Colour along a coil by |κ|·a relative to the target: mid → dark green, red above the target. */
export function curvatureColor(kappaA: number, target: number): string {
  const r = Math.abs(kappaA) / target;
  if (r > 1 + STRICT_TOLERANCE) return "#c62828";
  const t = Math.min(1, r);
  // #8cc79e (straight) → #0b3d1a (at the target)
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `rgb(${mix(140, 11)}, ${mix(199, 61)}, ${mix(158, 26)})`;
}
