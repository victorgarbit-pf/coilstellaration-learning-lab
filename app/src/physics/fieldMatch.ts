/**
 * "Find the coil": how far the field of a candidate coil is from a target field, and a small
 * optimizer that moves the coil's nodes to reduce it. This is the coil-design problem in
 * miniature: a target field in, a coil out.
 *
 * Fields are compared after a display transform supplied by the caller (the colour scale's
 * normalisation, which maps B_z to [−1, 1]). So "mismatch 0" means the two pictures are
 * identical, and the huge values right next to a wire do not swamp the comparison (the
 * transform saturates). Nodes closer than `minDistance` to the *target* coil are left out.
 *
 * Nodes near the *candidate* coil are faded out smoothly: weight 0 on the wire, rising to 1 at
 * `fade` (a smoothstep in distance). Without it the saturated value at a node flips from −1 to
 * +1 as the wire crosses it, so the mismatch jumps; a node exactly on a wire (the starting
 * circle's vertices sit on grid nodes) gives the finite-difference gradient garbage and the
 * optimizer stalls. A hard cut-off instead of the fade would also jump.
 */

import { Filament } from "./filament";
import { createDescent } from "./optimize";
import { Grid2D, planarFieldOnGrid } from "./planarField";
import { Vector3, vec3 } from "./vector3";

export type Transform = (bz: number) => number;

export interface FieldTarget {
  grid: Grid2D;
  current: number;
  /** Transformed target B_z at each node (NaN where left out). */
  values: Float64Array;
  minDistance: number;
  transform: Transform;
  /** Nodes within this distance of the candidate coil are faded out smoothly [m]. */
  fade: number;
}

export function makeFieldTarget(coil: Filament, current: number, grid: Grid2D, transform: Transform, minDistance: number, fade = 0.06): FieldTarget {
  const f = planarFieldOnGrid(coil, current, grid);
  const values = new Float64Array(f.bz.length);
  for (let k = 0; k < values.length; k++) values[k] = f.distance[k] < minDistance ? NaN : transform(f.bz[k]);
  return { grid, current, values, minDistance, transform, fade };
}

/** 0 on the wire, 1 from `fade` on, smooth (C¹) in between. */
function fadeWeight(distance: number, fade: number): number {
  const s = Math.min(1, distance / fade);
  return s * s * (3 - 2 * s);
}

/**
 * Weighted root-mean-square difference of the transformed fields over the compared nodes,
 * divided by 2 so it lies in [0, 1] (the transform's range is [−1, 1]). 0: identical pictures.
 */
export function fieldMismatch(coil: Filament, current: number, t: FieldTarget): number {
  const f = planarFieldOnGrid(coil, current, t.grid);
  let sum = 0, wsum = 0;
  for (let k = 0; k < t.values.length; k++) {
    const target = t.values[k];
    if (Number.isNaN(target)) continue;
    const w = fadeWeight(f.distance[k], t.fade);
    // On the wire (within round-off), B_z is not finite; the weight there is ~0 anyway.
    if (w === 0 || !Number.isFinite(f.bz[k])) continue;
    const d = t.transform(f.bz[k]) - target;
    sum += w * d * d;
    wsum += w;
  }
  return wsum === 0 ? 1 : Math.sqrt(sum / wsum) / 2;
}

export interface FieldFitOptions {
  current: number;
  target: FieldTarget;
  /** Nodes are kept inside [−box, box]² by a penalty. */
  box: number;
}

/** Gradient descent on the (x, y) of every node of a closed coil, minimising `fieldMismatch`. */
export function createFieldFit(start: readonly Vector3[], o: FieldFitOptions) {
  const toPoints = (x: readonly number[]) => Array.from({ length: x.length / 2 }, (_, i) => vec3(x[2 * i], x[2 * i + 1], 0));
  const objective = (x: number[]) => {
    let penalty = 0;
    for (const v of x) penalty += Math.max(0, Math.abs(v) - o.box) ** 2;
    return fieldMismatch({ points: toPoints(x), closed: true }, o.current, o.target) + 10 * penalty;
  };
  const descent = createDescent(start.flatMap((p) => [p.x, p.y]), objective, { initialStep: 0.04, maxStep: 0.15, h: 1e-4 });
  return {
    step(iterations: number) {
      const r = descent.step(iterations);
      return { points: toPoints(descent.x), losses: r.losses, converged: r.converged, loss: descent.loss };
    },
  };
}
