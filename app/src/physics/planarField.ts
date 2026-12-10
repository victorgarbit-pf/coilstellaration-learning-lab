/**
 * Field of a planar filament evaluated on a regular grid in the same plane (z = 0).
 *
 * For a wire lying in the z = 0 plane and evaluation points also in that plane,
 * dℓ and (x − r) are both in-plane, so dℓ × (x − r) is parallel to ẑ: the field is
 * exactly out-of-plane, B = B_z ẑ. We still call the full 3D operator and *check*
 * this, rather than using a special 2D formula, so all steps share one operator.
 *
 * Coordinates are right-handed: x to the right, y up, z out of the screen.
 * B_z > 0 means the field points out of the screen.
 */

import { BiotSavartOptions, biotSavartFlat } from "./biotSavart";
import { Filament, distanceToFilament, filamentSegments } from "./filament";

export interface Grid2D {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  /** Number of nodes along x and y (node-centred, endpoints included). */
  nx: number;
  ny: number;
}

export interface PlanarFieldResult {
  grid: Grid2D;
  /** B_z [T] at node (i, j) stored at index j * nx + i; j = 0 is y = yMin (bottom). */
  bz: Float64Array;
  /** Distance [m] from each node to the filament. */
  distance: Float64Array;
  /** Largest |B_x|, |B_y| seen, as a sanity check (should be ~0). */
  maxInPlaneComponent: number;
}

export function gridX(g: Grid2D, i: number): number {
  return g.xMin + ((g.xMax - g.xMin) * i) / (g.nx - 1);
}
export function gridY(g: Grid2D, j: number): number {
  return g.yMin + ((g.yMax - g.yMin) * j) / (g.ny - 1);
}

export function gridPoints(g: Grid2D): Float64Array {
  const pts = new Float64Array(g.nx * g.ny * 3);
  for (let j = 0; j < g.ny; j++) {
    const y = gridY(g, j);
    for (let i = 0; i < g.nx; i++) {
      const k = j * g.nx + i;
      pts[3 * k] = gridX(g, i);
      pts[3 * k + 1] = y;
      pts[3 * k + 2] = 0;
    }
  }
  return pts;
}

export function planarFieldOnGrid(
  filament: Filament,
  current: number,
  grid: Grid2D,
  options: BiotSavartOptions = {},
): PlanarFieldResult {
  for (const p of filament.points) {
    if (p.z !== 0) throw new Error("planarFieldOnGrid expects a filament in the z = 0 plane");
  }
  const pts = gridPoints(grid);
  const B = biotSavartFlat(filament, current, pts, options);
  const n = grid.nx * grid.ny;
  const bz = new Float64Array(n);
  let maxInPlane = 0;
  for (let k = 0; k < n; k++) {
    bz[k] = B[3 * k + 2];
    const bx = Math.abs(B[3 * k]);
    const by = Math.abs(B[3 * k + 1]);
    if (bx > maxInPlane) maxInPlane = bx;
    if (by > maxInPlane) maxInPlane = by;
  }
  const distance = distanceToFilament(filamentSegments(filament), pts);
  return { grid, bz, distance, maxInPlaneComponent: maxInPlane };
}
