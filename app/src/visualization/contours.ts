/**
 * Marching squares on a node-centred grid. Returns line segments in fractional grid-index
 * coordinates (i, j); callers map them to world/pixel coordinates.
 *
 * Cells with any non-finite corner are skipped (masked regions, on-wire NaNs).
 * Saddle cells are resolved with the cell-centre average.
 */

export type ContourSegment = [number, number, number, number]; // i0, j0, i1, j1

export function marchingSquares(values: Float64Array, nx: number, ny: number, level: number): ContourSegment[] {
  const segs: ContourSegment[] = [];
  const v = (i: number, j: number) => values[j * nx + i];
  // Interpolated crossing between two corners along an edge.
  const lerp = (a: number, b: number) => (level - a) / (b - a);
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const v00 = v(i, j), v10 = v(i + 1, j), v11 = v(i + 1, j + 1), v01 = v(i, j + 1);
      if (!(Number.isFinite(v00) && Number.isFinite(v10) && Number.isFinite(v11) && Number.isFinite(v01))) continue;
      const code = (v00 > level ? 1 : 0) | (v10 > level ? 2 : 0) | (v11 > level ? 4 : 0) | (v01 > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      // Edge crossing points: bottom (j), right (i+1), top (j+1), left (i).
      const B = (): [number, number] => [i + lerp(v00, v10), j];
      const R = (): [number, number] => [i + 1, j + lerp(v10, v11)];
      const T = (): [number, number] => [i + lerp(v01, v11), j + 1];
      const L = (): [number, number] => [i, j + lerp(v00, v01)];
      const add = (p: [number, number], q: [number, number]) => segs.push([p[0], p[1], q[0], q[1]]);
      switch (code) {
        case 1: case 14: add(L(), B()); break;
        case 2: case 13: add(B(), R()); break;
        case 3: case 12: add(L(), R()); break;
        case 4: case 11: add(R(), T()); break;
        case 6: case 9: add(B(), T()); break;
        case 7: case 8: add(L(), T()); break;
        case 5: case 10: {
          const centreAbove = (v00 + v10 + v11 + v01) / 4 > level;
          // code 5: corners 00 and 11 above.
          if ((code === 5) === centreAbove) { add(L(), T()); add(B(), R()); }
          else { add(L(), B()); add(R(), T()); }
          break;
        }
      }
    }
  }
  return segs;
}

