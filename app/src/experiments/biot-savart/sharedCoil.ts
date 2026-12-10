/**
 * The learner's closed coil, shared across Chapter 2: Step 2.1's "close the wire" animation
 * ends on the starting circle (8 nodes); the learner reshapes it there or in 2.2, which converts it
 * to Fourier coefficients.
 */

import { ellipseVertices } from "../../physics/filament";
import { Vector3 } from "../../physics/vector3";

/** The lab's default coil current [A]. */
export const COIL_CURRENT = 500;

/** Where the closed coil of Step 2.1 starts: 8 nodes on a circle of radius 0.5 m, counter-clockwise. */
export const START_NODES: Vector3[] = ellipseVertices(0.5, 0.5, 8);

export interface SharedCoil {
  points: Vector3[];
  /** Signed current [A]. */
  current: number;
}
export const START_COIL: SharedCoil = { points: START_NODES, current: COIL_CURRENT };
