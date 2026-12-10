/**
 * The welcome example (scientific-data/export_welcome.py): a second row of the CoilStellaration
 * dataset, chosen for its smooth coils so the first 3D views look calm. 3 field periods, 5 coils
 * per half-period (30 coils), refined by DESC; max |B·n|/|B| 1.0% (welcomeExample.test.ts checks
 * the app reproduces it). Used by "Start here" and by Chapter 1's stellarator. Chapters 3–7 use
 * the curated example (export_example.py), the one CoilStellaration's own scripts use.
 */

import welcome from "../../data/welcome_Dbo6dqcRFGaTZz64rTo5XCB.json";
import coilsetFile from "../../data/coilset_D8NKF9xk7GBJn84mTHs3RxA.json";
import { CoilsetData, ExpandedCoil, expandCoilset } from "../../physics/coilset";
import { BoundaryData, surfaceGrid } from "../../physics/surface";
import { ViewSurface } from "../../visualization/CoilViewport3D";

export const WELCOME_BOUNDARY = welcome.boundary as BoundaryData;
export const WELCOME_COILSET = coilsetFile.coilset as CoilsetData;
export const WELCOME_IDS = welcome.ids;

/** All 30 coils, sampled for drawing. */
export function welcomeCoils(samples = 192): ExpandedCoil[] {
  return expandCoilset(WELCOME_COILSET, samples);
}

const N_THETA = 48;
const N_PHI = 40 * WELCOME_BOUNDARY.n_field_periods;

/** The whole boundary in plain light grey. */
export function welcomeSurface(): ViewSurface {
  const thetas = Array.from({ length: N_THETA }, (_, j) => (2 * Math.PI * j) / N_THETA);
  const phis = Array.from({ length: N_PHI }, (_, i) => (2 * Math.PI * i) / N_PHI);
  const positions = surfaceGrid(WELCOME_BOUNDARY, thetas, phis).map((p) => p.position);
  return { positions, nU: N_THETA, nV: N_PHI, colors: positions.map(() => [214, 219, 224]) };
}
