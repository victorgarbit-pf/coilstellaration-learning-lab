/**
 * Loss against optimizer iteration, log-scaled y: the training-curve view of coil fitting.
 * Rendering only.
 */

import { useRef } from "react";
import { useElementSize } from "./useElementSize";

export interface LossPlotProps {
  /** Loss after each iteration (iteration 0 = the starting loss). */
  history: number[];
  /** Horizontal reference lines, e.g. goals. */
  marks?: { value: number; label: string }[];
  /** Formats a loss value for the y labels. */
  format: (v: number) => string;
  yLabel: string;
}

const H = 130;
const M = { left: 52, right: 10, top: 8, bottom: 26 };

export function LossPlot({ history, marks = [], format, yLabel }: LossPlotProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(ref);
  const W = Math.max(0, width - M.left - M.right);
  const h = H - M.top - M.bottom;
  const finite = history.filter((v) => Number.isFinite(v) && v > 0);
  const all = [...finite, ...marks.map((m) => m.value)];
  const lo = Math.floor(Math.log10(Math.min(...all, 1)));
  const hi = Math.ceil(Math.log10(Math.max(...all, 1e-9)));
  const ly0 = Math.min(lo, hi - 1), ly1 = hi;
  const n = Math.max(history.length - 1, 10);
  const px = (i: number) => M.left + (i / n) * W;
  const py = (v: number) => M.top + h - ((Math.log10(v) - ly0) / (ly1 - ly0)) * h;
  const path = history
    .map((v, i) => (Number.isFinite(v) && v > 0 ? `${i === 0 ? "M" : "L"}${px(i).toFixed(1)},${py(v).toFixed(1)}` : ""))
    .join("");
  const yTicks: number[] = [];
  for (let e = ly0; e <= ly1; e++) yTicks.push(10 ** e);

  return (
    <div ref={ref} className="loss-plot">
      {W > 0 && (
        <svg width={width} height={H} role="img" aria-label={`${yLabel} against optimizer iteration`}>
          {yTicks.map((t) => (
            <g key={t} className="tick">
              <line className="gridline" x1={M.left} x2={M.left + W} y1={py(t)} y2={py(t)} />
              <text x={M.left - 6} y={py(t) + 4} textAnchor="end">{format(t)}</text>
            </g>
          ))}
          {marks.map((m) => (
            <g key={m.label} className="goal">
              <line x1={M.left} x2={M.left + W} y1={py(m.value)} y2={py(m.value)} />
              <text x={M.left + W - 4} y={py(m.value) - 4} textAnchor="end">{m.label}</text>
            </g>
          ))}
          <rect className="frame" x={M.left} y={M.top} width={W} height={h} />
          {path && <path className="loss-line" d={path} />}
          <text className="axis-label" x={M.left + W / 2} y={H - 4} textAnchor="middle">
            iteration{history.length > 1 ? ` (${history.length - 1})` : ""}
          </text>
          <text className="axis-label" transform={`translate(11 ${M.top + h / 2}) rotate(-90)`} textAnchor="middle">
            {yLabel}
          </text>
        </svg>
      )}
    </div>
  );
}
