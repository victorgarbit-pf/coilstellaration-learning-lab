/**
 * A quantity along a closed coil (x: curve parameter s from 0° to 360°), with symmetric limit
 * lines ±limit: the part beyond them is drawn in red. Click or drag to pick a point.
 * Rendering only.
 */

import { PointerEvent, useRef } from "react";
import { useElementSize } from "./useElementSize";

const H = 150;
const M = { left: 46, right: 10, top: 8, bottom: 30 };

export function ProfilePlot({ values, limit, limitLabel, cursor, onPick, yLabel }: {
  /** Samples at s_k = 360°·k/n. */
  values: readonly number[];
  limit: number;
  limitLabel: string;
  /** Index of the picked sample. */
  cursor: number;
  onPick: (k: number) => void;
  yLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(ref);
  const W = Math.max(0, width - M.left - M.right);
  const h = H - M.top - M.bottom;
  const n = values.length;
  const ext = Math.max(limit * 1.25, ...values.map((v) => Math.abs(v) * 1.05));
  const px = (k: number) => M.left + (k / n) * W;
  const py = (v: number) => M.top + h / 2 - (v / ext) * (h / 2);
  const line = values.map((v, k) => `${k === 0 ? "M" : "L"}${px(k).toFixed(1)},${py(v).toFixed(1)}`).join("") + `L${px(n).toFixed(1)},${py(values[0]).toFixed(1)}`;
  // Over-limit stretches, as separate red pieces.
  let over = "";
  for (let k = 0; k < n; k++) {
    const a = values[k], b = values[(k + 1) % n];
    if (Math.abs(a) > limit || Math.abs(b) > limit) over += `M${px(k).toFixed(1)},${py(a).toFixed(1)}L${px(k + 1).toFixed(1)},${py(b).toFixed(1)}`;
  }
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const k = Math.round(((e.clientX - box.left - M.left) / W) * n);
    onPick(((k % n) + n) % n);
  };
  const ticks = [0, 90, 180, 270, 360];
  const yTicks = [-limit, 0, limit];

  return (
    <div ref={ref} className="profile-plot">
      {W > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${yLabel} along the coil`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pick(e);
          }}
          onPointerMove={(e) => e.buttons && pick(e)}
        >
          <rect className="beyond" x={M.left} y={M.top} width={W} height={Math.max(0, py(limit) - M.top)} />
          <rect className="beyond" x={M.left} y={py(-limit)} width={W} height={Math.max(0, M.top + h - py(-limit))} />
          {ticks.map((t) => (
            <g key={t} className="tick">
              <line x1={px((t / 360) * n)} x2={px((t / 360) * n)} y1={M.top + h} y2={M.top + h + 4} />
              <text x={px((t / 360) * n)} y={M.top + h + 15} textAnchor="middle">{t}°</text>
            </g>
          ))}
          {yTicks.map((t) => (
            <g key={t} className="tick">
              <text x={M.left - 6} y={py(t) + 4} textAnchor="end">{t.toFixed(t === 0 ? 0 : 2)}</text>
            </g>
          ))}
          <line className="zero" x1={M.left} x2={M.left + W} y1={py(0)} y2={py(0)} />
          <g className="limit">
            <line x1={M.left} x2={M.left + W} y1={py(limit)} y2={py(limit)} />
            <line x1={M.left} x2={M.left + W} y1={py(-limit)} y2={py(-limit)} />
            <text x={M.left + W - 4} y={py(limit) - 4} textAnchor="end">{limitLabel}</text>
          </g>
          <rect className="frame" x={M.left} y={M.top} width={W} height={h} />
          <path className="profile" d={line} />
          {over && <path className="profile over" d={over} />}
          <line className="cursor" x1={px(cursor)} x2={px(cursor)} y1={M.top} y2={M.top + h} />
          <circle className="cursor-dot" cx={px(cursor)} cy={py(values[cursor])} r={4.5} />
          <text className="axis-label" x={M.left + W / 2} y={H - 2} textAnchor="middle">
            position along the coil, s
          </text>
          <text className="axis-label" transform={`translate(11 ${M.top + h / 2}) rotate(-90)`} textAnchor="middle">
            {yLabel}
          </text>
        </svg>
      )}
    </div>
  );
}
