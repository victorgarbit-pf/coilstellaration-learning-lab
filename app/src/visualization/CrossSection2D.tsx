/**
 * 2D view of a poloidal cut plane: the field through it as a heatmap (R horizontal, Z
 * vertical), and dots where the coils pierce it. Synced with the 3D view's cut plane.
 * Rendering only.
 */

import { useEffect, useRef } from "react";
import { ColorScale } from "./colormap";
import { heatmapCanvas } from "./heatmap";
import { useElementSize } from "./useElementSize";
import { niceTicks } from "./viewport";

export interface CrossingDot {
  R: number;
  Z: number;
  color: string;
  /** Drawn larger (the selected stored coil). */
  emphasis?: boolean;
}

export interface CrossingOutline {
  /** (R, Z) [m] of a coil's points, projected onto the plane. */
  points: [number, number][];
  color: string;
  /** Dashed: a nearby coil that does not cross the plane. */
  dashed?: boolean;
}

const M = { left: 44, right: 10, top: 8, bottom: 36 };

export function CrossSection2D({ values, distance, n, extent, maskDistance, scale, dots, outlines = [], label, transparentMask = false, clip }: {
  /** Node-centred values, index j * n + i, j = 0 at zMin, i = 0 at rMin. */
  values: Float64Array;
  distance: Float64Array;
  n: number;
  extent: { rMin: number; rMax: number; zMin: number; zMax: number };
  maskDistance: number;
  scale: ColorScale;
  dots: CrossingDot[];
  /** Whole coils, projected onto the plane, drawn as thin lines under the dots. */
  outlines?: CrossingOutline[];
  label: string;
  /** Leave masked nodes white instead of grey. */
  transparentMask?: boolean;
  /** Colour only inside this closed outline, (R, Z) [m], with a smooth edge. */
  clip?: [number, number][];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width } = useElementSize(wrap);
  const side = Math.max(0, Math.min(width, 420) - M.left - M.right);
  const { rMin, rMax, zMin, zMax } = extent;
  const px = (R: number) => M.left + ((R - rMin) / (rMax - rMin)) * side;
  const py = (Z: number) => M.top + ((zMax - Z) / (zMax - zMin)) * side;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || side <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(side * dpr);
    canvas.height = Math.round(side * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.7; // same lightening as the 2D steps
    if (clip) {
      const W = canvas.width;
      ctx.beginPath();
      clip.forEach(([R, Z], i) => {
        const x = ((R - rMin) / (rMax - rMin)) * W, y = ((zMax - Z) / (zMax - zMin)) * W;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.clip();
    }
    // Node-centred: stretch so the outer node centres sit on the frame.
    const cell = canvas.width / (n - 1);
    ctx.drawImage(heatmapCanvas(values, distance, n, n, maskDistance, scale, transparentMask), -cell / 2, -cell / 2, canvas.width + cell, canvas.height + cell);
  }, [values, distance, n, maskDistance, scale, side, transparentMask, clip, rMin, rMax, zMin, zMax]);

  const ticksR = niceTicks(rMin, rMax, 6), ticksZ = niceTicks(zMin, zMax, 6);
  const H = side + M.top + M.bottom;
  return (
    <div ref={wrap} className="cross-section">
      <div style={{ position: "relative", width: side + M.left + M.right, height: H }} role="img" aria-label={label}>
        <canvas ref={canvasRef} style={{ position: "absolute", left: M.left, top: M.top, width: side, height: side }} />
        <svg width={side + M.left + M.right} height={H} style={{ position: "absolute", left: 0, top: 0 }} aria-hidden="true">
          <defs>
            <clipPath id="cross-clip">
              <rect x={M.left} y={M.top} width={side} height={side} />
            </clipPath>
          </defs>
          <rect x={M.left} y={M.top} width={side} height={side} className="frame" />
          {ticksR.map((t) => (
            <g key={`r${t}`} className="tick">
              <line x1={px(t)} x2={px(t)} y1={M.top + side} y2={M.top + side + 4} />
              <text x={px(t)} y={M.top + side + 16} textAnchor="middle">{t}</text>
            </g>
          ))}
          {ticksZ.map((t) => (
            <g key={`z${t}`} className="tick">
              <line x1={M.left - 4} x2={M.left} y1={py(t)} y2={py(t)} />
              <text x={M.left - 7} y={py(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          <text className="axis-label" x={M.left + side / 2} y={H - 4} textAnchor="middle">R [m] (distance from the z axis)</text>
          <text className="axis-label" transform={`translate(12 ${M.top + side / 2}) rotate(-90)`} textAnchor="middle">Z [m]</text>
          <g clipPath="url(#cross-clip)">
            {outlines.map((o, k) => (
              <polygon key={`o${k}`} points={o.points.map(([R, Z]) => `${px(R)},${py(Z)}`).join(" ")} fill="none" stroke={o.color} strokeWidth={1.5} opacity={0.8} strokeDasharray={o.dashed ? "5 4" : undefined} />
            ))}
            {dots.map((d, k) => (
              <circle key={k} cx={px(d.R)} cy={py(d.Z)} r={d.emphasis ? 6 : 4.5} fill={d.color} stroke="#fff" strokeWidth={1.5} />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
