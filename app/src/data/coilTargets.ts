/**
 * Real CoilStellaration coils as 2D targets for the "match the coil" exercise.
 *
 * Data: coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json, exported unchanged by
 * scientific-data/export_coilset.py (provenance inside the file). Each unique coil is
 * sampled from its Fourier coefficients and projected onto its own best-fit plane,
 * at true scale, centred on the plot.
 */

import { signedAreaXY } from "../physics/filament";
import { projectSeries, reverseSeries, sampleFourierXYZ } from "../physics/fourierCurve";
import { projectOntoBestFitPlane } from "../physics/projection";
import coilsetFile from "./coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";

export const COILSET = coilsetFile.coilset;
export const COILSET_PROVENANCE = coilsetFile.provenance;

/** Coils after stellarator-symmetry and field-period expansion (rule in docs/architecture.md). */
export const TOTAL_COILS = COILSET.coil_x_n.length * (COILSET.is_stellarator_symmetric ? 2 : 1) * COILSET.n_field_periods;

export interface CoilTarget {
  /** 0-based index of the unique coil in the coilset. */
  index: number;
  /** Face-on outline [m], centred on the origin, counter-clockwise: [right (outward), up]. */
  outline: [number, number][];
  /** The same outline as an exact 2D Fourier series in DESC layout, counter-clockwise. */
  fourier: { u: number[]; v: number[] };
  /** RMS distance of the 3D coil from the plane it is projected onto [m]. */
  rmsOutOfPlane: number;
  /** Coil current [A]. */
  current: number;
}

const SAMPLES = 256;

export const COIL_TARGETS: CoilTarget[] = COILSET.coil_x_n.map((x, index) => {
  const c3 = { x, y: COILSET.coil_y_n[index], z: COILSET.coil_z_n[index] };
  const p = projectOntoBestFitPlane(sampleFourierXYZ(c3, SAMPLES));
  const u = projectSeries(c3, p.right, p.centroid), v = projectSeries(c3, p.up, p.centroid);
  // Orient every outline counter-clockwise so a matching coil with I > 0 has B_z > 0 inside.
  const ccw = signedAreaXY(p.uv.map(([x, y]) => ({ x, y, z: 0 }))) >= 0;
  return {
    index,
    outline: ccw ? p.uv : [...p.uv].reverse(),
    fourier: ccw ? { u, v } : { u: reverseSeries(u), v: reverseSeries(v) },
    rmsOutOfPlane: p.rmsOutOfPlane,
    current: COILSET.currents[index],
  };
});
