/**
 * Where field lines cross one cross-section (R, Z) of the torus, each time they come round:
 * one colour per line; optionally arrows (Step 3.3's illustrative field). Equal scales in R and Z. Rendering only.
 */

import { useId, useRef } from "react";
import { useElementSize } from "./useElementSize";

export interface SectionSeries {
  points: { R: number; Z: number }[];
  color: string;
}

/** A straight segment in (R, Z) [m], with an arrowhead at `to` if `head`. */
export interface SectionArrow {
  from: [number, number];
  to: [number, number];
  color: string;
  width: number;
  head?: boolean;
  /** A white outline, so the arrow stands out on coloured backgrounds. */
  halo?: boolean;
}

export function SectionPlot({ series, outlines = [], dots = [], arrows = [], colouredOutline, extent, label }: {
  series: SectionSeries[];
  /** A closed curve drawn as segments, one colour per point (segment from point i to i + 1), under the other outlines. */
  colouredOutline?: { points: [number, number][]; colors: string[]; width: number };
  /** Closed curves, e.g. the target boundary (class "target") or a coil (class "coil"). */
  outlines?: { points: [number, number][]; className: string }[];
  dots?: { R: number; Z: number; className: string; r: number }[];
  /** Drawn last, in order. */
  arrows?: SectionArrow[];
  extent: { rMin: number; rMax: number; zMin: number; zMax: number };
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clip = useId();
  const { width } = useElementSize(ref);
  const M = 34;
  // Equal scales, at most 460 px wide and 420 px tall.
  const k = Math.max(0, Math.min((Math.min(width, 460) - 2 * M) / (extent.rMax - extent.rMin), 420 / (extent.zMax - extent.zMin)));
  const W = (extent.rMax - extent.rMin) * k;
  const H = (extent.zMax - extent.zMin) * k;
  const x = (R: number) => M + (R - extent.rMin) * k;
  const y = (Z: number) => M / 2 + (extent.zMax - Z) * k;
  const ticks = (a: number, b: number) => {
    const step = b - a > 0.8 ? 0.2 : b - a > 0.3 ? 0.1 : 0.05;
    const out: number[] = [];
    for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
    return out;
  };
  return (
    <div ref={ref} className="section-plot">
      {W > 0 && (
        <svg width={W + 2 * M} height={H + M * 1.5} role="img" aria-label={label}>
          <defs>
            <clipPath id={clip}>
              <rect x={M} y={M / 2} width={W} height={H} />
            </clipPath>
          </defs>
          <rect className="frame" x={M} y={M / 2} width={W} height={H} />
          {ticks(extent.rMin, extent.rMax).map((t) => (
            <g key={`r${t}`} className="tick">
              <line x1={x(t)} x2={x(t)} y1={M / 2 + H} y2={M / 2 + H + 4} />
              <text x={x(t)} y={M / 2 + H + 15} textAnchor="middle">{t.toFixed(2)}</text>
            </g>
          ))}
          {ticks(extent.zMin, extent.zMax).map((t) => (
            <g key={`z${t}`} className="tick">
              <line x1={M - 4} x2={M} y1={y(t)} y2={y(t)} />
              <text x={M - 6} y={y(t) + 4} textAnchor="end">{t.toFixed(2)}</text>
            </g>
          ))}
          <text className="axis-label" x={M + W / 2} y={H + M * 1.5 - 3} textAnchor="middle">R [m]</text>
          <text className="axis-label" x={M + 4} y={M / 2 + 12}>Z [m]</text>
          <g clipPath={`url(#${clip})`}>
          {colouredOutline && (
            <g strokeWidth={colouredOutline.width} strokeLinecap="round">
              {colouredOutline.points.map(([R, Z], i) => {
                const [R2, Z2] = colouredOutline.points[(i + 1) % colouredOutline.points.length];
                return <line key={`c${i}`} x1={x(R)} y1={y(Z)} x2={x(R2)} y2={y(Z2)} stroke={colouredOutline.colors[i]} />;
              })}
            </g>
          )}
          {outlines.map((o, i) => (
            <polygon key={i} className={o.className} points={o.points.map(([R, Z]) => `${x(R).toFixed(1)},${y(Z).toFixed(1)}`).join(" ")} />
          ))}
          {series.map((s, i) => (
            <g key={i} fill={s.color}>
              {s.points.map((p, j) => (
                <circle key={j} cx={x(p.R)} cy={y(p.Z)} r={1.8} />
              ))}
            </g>
          ))}
          {dots.map((d, i) => (
            <circle key={`d${i}`} className={d.className} cx={x(d.R)} cy={y(d.Z)} r={d.r} />
          ))}
          {arrows.map((a, i) => {
            const x1 = x(a.from[0]), y1 = y(a.from[1]), x2 = x(a.to[0]), y2 = y(a.to[1]);
            const len = Math.hypot(x2 - x1, y2 - y1);
            if (len < 0.5) return null;
            const ux = (x2 - x1) / len, uy = (y2 - y1) / len, hl = 3 + 2.5 * a.width, hw = 1.5 + 1.2 * a.width;
            const lx2 = a.head ? x2 - ux * hl * 0.8 : x2, ly2 = a.head ? y2 - uy * hl * 0.8 : y2;
            const cap = a.head ? "round" : "butt";
            const head = `${x2},${y2} ${x2 - ux * hl - uy * hw},${y2 - uy * hl + ux * hw} ${x2 - ux * hl + uy * hw},${y2 - uy * hl - ux * hw}`;
            return (
              <g key={`a${i}`}>
                {a.halo && (
                  <g stroke="white" fill="white" strokeWidth={a.width + 3} strokeLinejoin="round">
                    <line x1={x1} y1={y1} x2={lx2} y2={ly2} strokeLinecap={cap} />
                    {a.head && <polygon strokeWidth={3} points={head} />}
                  </g>
                )}
                <g stroke={a.color} fill={a.color}>
                  <line x1={x1} y1={y1} x2={lx2} y2={ly2} strokeWidth={a.width} strokeLinecap={cap} />
                  {a.head && <polygon stroke="none" points={head} />}
                </g>
              </g>
            );
          })}
          </g>
        </svg>
      )}
    </div>
  );
}
