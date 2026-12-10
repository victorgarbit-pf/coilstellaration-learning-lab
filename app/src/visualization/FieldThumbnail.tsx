/** A small heatmap of a 2D field with x and y axes, and no wire drawn: e.g. a target to reproduce. */

import { useEffect, useRef } from "react";
import { PlanarFieldResult } from "../physics/planarField";
import { ColorScale } from "./colormap";
import { heatmapCanvas } from "./heatmap";
import { niceTicks } from "./viewport";

const M = { left: 30, right: 6, top: 6, bottom: 30 };

export function FieldThumbnail({ field, scale, maskDistance, size, label }: {
  field: PlanarFieldResult;
  scale: ColorScale;
  maskDistance: number;
  /** Side of the square plot area [px], axes not included. */
  size: number;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const g = field.grid;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.7; // same lightening as the main plot
    ctx.drawImage(heatmapCanvas(field.bz, field.distance, g.nx, g.ny, maskDistance, scale), 0, 0, canvas.width, canvas.height);
  }, [field, scale, maskDistance, size, g.nx, g.ny]);

  const W = size + M.left + M.right, H = size + M.top + M.bottom;
  const px = (x: number) => M.left + ((x - g.xMin) / (g.xMax - g.xMin)) * size;
  const py = (y: number) => M.top + ((g.yMax - y) / (g.yMax - g.yMin)) * size;
  const ticks = niceTicks(g.xMin, g.xMax, 2);
  return (
    <div className="field-thumbnail" style={{ width: W, height: H }} role="img" aria-label={label}>
      <canvas ref={ref} style={{ left: M.left, top: M.top, width: size, height: size }} />
      <svg width={W} height={H} aria-hidden="true">
        <rect x={M.left} y={M.top} width={size} height={size} className="frame" />
        {ticks.map((t) => (
          <g key={t} className="tick">
            <line x1={px(t)} x2={px(t)} y1={M.top + size} y2={M.top + size + 3} />
            <text x={px(t)} y={M.top + size + 13} textAnchor="middle">{t}</text>
            <line x1={M.left - 3} x2={M.left} y1={py(t)} y2={py(t)} />
            <text x={M.left - 5} y={py(t) + 3} textAnchor="end">{t}</text>
          </g>
        ))}
        <text className="axis-label" x={M.left + size / 2} y={H - 3} textAnchor="middle">x [m]</text>
        <text className="axis-label" transform={`translate(9 ${M.top + size / 2}) rotate(-90)`} textAnchor="middle">y [m]</text>
      </svg>
    </div>
  );
}
