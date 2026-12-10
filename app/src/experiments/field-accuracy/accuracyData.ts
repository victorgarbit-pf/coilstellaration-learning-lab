/**
 * Chapter 3's shared data: the curated example's plasma boundary, its REGCOIL and DESC coilsets
 * and their exported metrics (scientific-data/export_example.py; provenance in the JSON files),
 * a display grid on the boundary, and the normal field of a coilset on it.
 *
 * The display grid covers one field period (the field repeats every 2π/NFP: coils and boundary
 * have the same NFP symmetry), and is replicated round the torus for drawing. It is coarser
 * than CoilStellaration's metric grid (surface.test.ts validates on that one).
 */

import desc from "../../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import regcoil from "../../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import example from "../../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { CoilsetData, ExpandedCoil, asFilaments, expandCoilset } from "../../physics/coilset";
import { BoundaryData, NormalField, SurfacePoint, normalField, surfaceGrid } from "../../physics/surface";
import { Vector3 } from "../../physics/vector3";
import { ColorScale, divergingColor, normalize } from "../../visualization/colormap";
import { ViewSurface } from "../../visualization/CoilViewport3D";

export const BOUNDARY = example.boundary as BoundaryData;
export const NFP = BOUNDARY.n_field_periods;
export const PROVENANCE = example.provenance;
export const IDS = example.ids;
export const MINOR_RADIUS = example.metrics.desc.minor_radius;

export type CoilsetKey = "regcoil" | "desc";
/**
 * Chapter 3 comes before REGCOIL (Chapter 5) and DESC (Chapter 6), so the learner-facing labels
 * say what each coilset is, not which program made it; `source` names the program, once.
 */
export const COILSETS: Record<CoilsetKey, { label: string; source: string; data: CoilsetData; id: string; metrics: typeof example.metrics.desc }> = {
  regcoil: { label: "First guess", source: "made by REGCOIL, Chapter 5", data: regcoil.coilset, id: regcoil.provenance.id, metrics: example.metrics.regcoil },
  desc: { label: "Refined", source: "the first guess refined by DESC, Chapter 6", data: desc.coilset, id: desc.provenance.id, metrics: example.metrics.desc },
};

/** CoilStellaration's own numbers for |B·n|/|B| on its metric grid (half a poloidal turn, one period). */
export function exportedError(key: CoilsetKey): { max: number; mean: number } {
  const v = COILSETS[key].metrics.normalized_field_error;
  return { max: Math.max(...v), mean: v.reduce((a, b) => a + b, 0) / v.length };
}

/** Display grid: N_THETA poloidal × N_PHI toroidal points per field period. */
export const N_THETA = 48;
export const N_PHI = 40;
const THETAS = Array.from({ length: N_THETA }, (_, j) => (2 * Math.PI * j) / N_THETA);
const PERIOD_PHIS = Array.from({ length: N_PHI }, (_, i) => (2 * Math.PI * i) / (NFP * N_PHI));
const ALL_PHIS = Array.from({ length: N_PHI * NFP }, (_, i) => (2 * Math.PI * i) / (NFP * N_PHI));

/** One field period of the boundary, index k = i·N_THETA + j (θ fastest). */
export const PERIOD_POINTS: SurfacePoint[] = surfaceGrid(BOUNDARY, THETAS, PERIOD_PHIS);
/** The whole boundary, for drawing; vertex k ↔ period point k mod (N_THETA·N_PHI). */
export const ALL_POINTS: SurfacePoint[] = surfaceGrid(BOUNDARY, THETAS, ALL_PHIS);
export const ALL_POSITIONS: Vector3[] = ALL_POINTS.map((p) => p.position);

/** Points per coil for the display field (the validation uses 256). */
export const FIELD_SAMPLES = 128;
export const DRAW_SAMPLES = 192;

/** B·n and |B| on one field period, for any coilset. */
export function periodField(cs: CoilsetData): NormalField {
  return normalField(asFilaments(expandCoilset(cs, FIELD_SAMPLES)), PERIOD_POINTS);
}

const cache = new Map<CoilsetKey, NormalField>();
/** The exported coilsets' fields, computed once (about 0.3 s each). */
export function storedField(key: CoilsetKey): NormalField {
  let f = cache.get(key);
  if (!f) {
    f = periodField(COILSETS[key].data);
    cache.set(key, f);
  }
  return f;
}

export function errorStats(f: NormalField): { max: number; mean: number } {
  let max = 0, sum = 0;
  for (let k = 0; k < f.bn.length; k++) {
    const e = Math.abs(f.bn[k]) / f.bmag[k];
    max = Math.max(max, e);
    sum += e;
  }
  return { max, mean: sum / f.bn.length };
}

/** Signed B·n / |B|: blue where the field leaves the surface, red where it enters. */
export const ERROR_SCALE: ColorScale = { mode: "linear", vMax: 0.1, linThreshold: 0 };

/** The boundary coloured by signed B·n/|B| (replicated over all field periods). */
export function errorSurface(f: NormalField): ViewSurface {
  const n = f.bn.length;
  return {
    positions: ALL_POSITIONS,
    nU: N_THETA,
    nV: N_PHI * NFP,
    colors: ALL_POSITIONS.map((_, k) => divergingColor(normalize(f.bn[k % n] / f.bmag[k % n], ERROR_SCALE))),
  };
}

/** The boundary in plain light grey. */
export const PLAIN_SURFACE: ViewSurface = {
  positions: ALL_POSITIONS,
  nU: N_THETA,
  nV: N_PHI * NFP,
  colors: ALL_POSITIONS.map(() => [214, 219, 224]),
};

/** Coils as tubes, all the same pale green (the surface is the subject here). */
export function drawCoils(cs: CoilsetData): ExpandedCoil[] {
  return expandCoilset(cs, DRAW_SAMPLES);
}

export const pct = (v: number) => `${(100 * v).toFixed(v < 0.1 ? 2 : 1)}%`;
