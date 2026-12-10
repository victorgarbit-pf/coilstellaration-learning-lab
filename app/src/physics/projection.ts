/**
 * Project a 3D closed curve onto its best-fit plane, to show a coil "face-on" in 2D.
 *
 * The plane passes through the centroid with normal = the direction of least variance
 * (smallest eigenvector of the 3×3 covariance). In-plane axes are chosen to read like
 * a stellarator cross-section: "up" is ẑ projected into the plane, "right" points
 * away from the machine axis (increasing major radius). The projection is a flattening:
 * `rmsOutOfPlane` reports how far the curve leaves the plane.
 */

import { Vector3, add, cross, dot, norm, scale, sub, vec3 } from "./vector3";

/** Eigen-decomposition of a symmetric 3×3 matrix by cyclic Jacobi rotations. */
export function symmetricEigen3(m: number[][]): { values: number[]; vectors: Vector3[] } {
  const a = m.map((r) => [...r]);
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
    if (off < 1e-30 * (a[0][0] ** 2 + a[1][1] ** 2 + a[2][2] ** 2 + 1e-300)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (a[p][q] === 0) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p], akq = a[k][q];
        a[k][p] = c * akp - s * akq;
        a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k], aqk = a[q][k];
        a[p][k] = c * apk - s * aqk;
        a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p], vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq;
        v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]); // ascending
  return {
    values: order.map((i) => a[i][i]),
    vectors: order.map((i) => vec3(v[0][i], v[1][i], v[2][i])),
  };
}

export interface PlaneProjection {
  /** In-plane coordinates [m], relative to the centroid: [right, up]. */
  uv: [number, number][];
  centroid: Vector3;
  right: Vector3;
  up: Vector3;
  normal: Vector3;
  /** Root-mean-square distance of the points from the plane [m]. */
  rmsOutOfPlane: number;
}

export function projectOntoBestFitPlane(points: readonly Vector3[]): PlaneProjection {
  const n = points.length;
  const centroid = scale(points.reduce(add, vec3(0, 0, 0)), 1 / n);
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of points) {
    const d = [p.x - centroid.x, p.y - centroid.y, p.z - centroid.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += (d[i] * d[j]) / n;
  }
  const { values, vectors } = symmetricEigen3(cov);
  const normal = vectors[0];

  const inPlane = (w: Vector3) => sub(w, scale(normal, dot(w, normal)));
  const unit = (w: Vector3) => scale(w, 1 / norm(w));
  // "Up": ẑ projected into the plane; fall back to the largest-variance axis if ẑ ⟂ plane.
  const zp = inPlane(vec3(0, 0, 1));
  const up = norm(zp) > 1e-6 ? unit(zp) : vectors[2];
  // "Right": outward major-radius direction at the centroid, made orthogonal to up.
  let right = cross(up, normal);
  const radial = vec3(centroid.x, centroid.y, 0);
  if (norm(radial) > 1e-12 && dot(right, radial) < 0) right = scale(right, -1);
  const rightN = unit(right);

  const uv = points.map((p): [number, number] => {
    const d = sub(p, centroid);
    return [dot(d, rightN), dot(d, up)];
  });
  return { uv, centroid, right: rightN, up, normal: cross(rightN, up), rmsOutOfPlane: Math.sqrt(Math.max(0, values[0])) };
}
