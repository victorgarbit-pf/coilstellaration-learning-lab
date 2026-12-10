/** A small drawing of a closed planar coil [m], fitted to its box; optionally with its nodes. */

import { Vector3 } from "../physics/vector3";

export function CoilSketch({ points, nodes, label }: { points: readonly Pick<Vector3, "x" | "y">[]; nodes?: boolean; label: string }) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const pad = 0.06;
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const pts = points.map((p) => `${p.x - x0},${y1 - p.y}`).join(" ");
  return (
    <svg className="coil-sketch" viewBox={`0 0 ${x1 - x0} ${y1 - y0}`} role="img" aria-label={label}>
      <polygon points={pts} />
      {nodes && points.map((p, i) => <circle key={i} cx={p.x - x0} cy={y1 - p.y} r={0.022} />)}
    </svg>
  );
}
