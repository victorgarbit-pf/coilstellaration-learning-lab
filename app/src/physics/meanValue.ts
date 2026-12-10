/**
 * Mean value interpolation inside a closed polygon (Floater, "Mean value coordinates", Computer
 * Aided Geometric Design 20, 2003). Given values at the polygon's vertices, it returns a smooth
 * function inside that equals them on the boundary (linearly between vertices) and reproduces
 * linear functions exactly. Used by Step 2.3 to stretch a smooth surface across a 3D coil, like a
 * soap film: the coil's offset from its cut plane, interpolated over the plane.
 *
 * Weights: w_i = (tan(α_{i−1}/2) + tan(α_i/2)) / |v_i − x|, with α_i the signed angle at x between
 * v_i and v_{i+1}; the value is Σ w_i f_i / Σ w_i. With signed angles it stays defined outside the
 * polygon too (where Step 2.3 only needs it to be finite and smooth, beyond the drawn surface).
 */

type P2 = readonly [number, number];

export function meanValueInterpolate(polygon: readonly P2[], values: readonly number[], x: P2): number {
  const n = polygon.length;
  const dx = new Float64Array(n), dy = new Float64Array(n), r = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    dx[i] = polygon[i][0] - x[0];
    dy[i] = polygon[i][1] - x[1];
    r[i] = Math.hypot(dx[i], dy[i]);
    if (r[i] < 1e-14) return values[i]; // on a vertex
  }
  // tan(α_i / 2) for the edge i → i+1, from the signed angle between the two vectors.
  const tanHalf = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cross = dx[i] * dy[j] - dy[i] * dx[j];
    const dot = dx[i] * dx[j] + dy[i] * dy[j];
    // On an edge (cross = 0, dot < 0): the value is linear along it.
    if (Math.abs(cross) < 1e-14 * r[i] * r[j] && dot < 0) return (values[i] * r[j] + values[j] * r[i]) / (r[i] + r[j]);
    // tan(α/2) = sin α / (1 + cos α) = cross / (r_i r_j + dot)
    tanHalf[i] = cross / (r[i] * r[j] + dot);
  }
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const w = (tanHalf[(i - 1 + n) % n] + tanHalf[i]) / r[i];
    num += w * values[i];
    den += w;
  }
  return num / den;
}
