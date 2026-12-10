/**
 * Quantities against the optimizer step: one point per recorded state (no lines between
 * them would suggest data that does not exist, so points are joined only by a light guide),
 * optional limit lines and a marker at the current step. Rendering only.
 */

export interface StepSeries {
  values: number[];
  className: string;
  label: string;
}

export function StepPlot({ steps, series, limits = [], current, log = false, yLabel, format = (v) => String(v), height = 170 }: {
  steps: number[];
  series: StepSeries[];
  limits?: { y: number; label: string; className: string }[];
  /** Index into `steps` of the current state. */
  current: number;
  log?: boolean;
  yLabel: string;
  format?: (v: number) => string;
  height?: number;
}) {
  const W = 460, H = height, L = 52, R = 12, T = 30, B = 34;
  const all = [...series.flatMap((s) => s.values), ...limits.map((l) => l.y)].filter((v) => !log || v > 0);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (log) {
    lo = Math.log10(lo);
    hi = Math.log10(hi);
  }
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const sMax = Math.max(...steps);
  const x = (s: number) => L + (s / sMax) * (W - L - R);
  const y = (v: number) => T + (1 - ((log ? Math.log10(v) : v) - lo) / (hi - lo)) * (H - T - B);
  const ticks = log
    ? Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => 10 ** (Math.ceil(lo) + i))
    : Array.from({ length: 4 }, (_, i) => lo + pad + ((hi - lo - 2 * pad) * i) / 3);
  return (
    <svg className="step-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${yLabel} against optimizer step`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" className="tick">{format(t)}</text>
        </g>
      ))}
      {[0, 10, 20, 30, 40].filter((s) => s <= sMax).map((s) => (
        <text key={s} x={x(s)} y={H - B + 14} textAnchor="middle" className="tick">{s}</text>
      ))}
      <text x={W - R} y={H - 3} textAnchor="end" className="axis-label small">optimizer step →</text>
      <text x={4} y={13} className="axis-label">{yLabel}</text>
      {limits.map((l) => (
        <g key={l.label}>
          <line x1={L} x2={W - R} y1={y(l.y)} y2={y(l.y)} className={l.className} />
          <text x={W - R - 2} y={y(l.y) - 4} textAnchor="end" className="curve-label halo">{l.label}</text>
        </g>
      ))}
      <line x1={x(steps[current])} x2={x(steps[current])} y1={T} y2={H - B} className="step-marker" />
      {series.map((s) => (
        <g key={s.label} className={s.className}>
          <polyline points={s.values.map((v, i) => `${x(steps[i]).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} className="guide" />
          {s.values.map((v, i) => (
            <circle key={i} cx={x(steps[i])} cy={y(v)} r={i === current ? 4.5 : 2.2} />
          ))}
        </g>
      ))}
      {series.length > 1 && (
        <g>
          {series.map((s, i) => (
            <g key={s.label} className={s.className} transform={`translate(${W - R - 140 * (series.length - i) + 10}, 13)`}>
              <circle cx={0} cy={-4} r={3.5} />
              <text x={8} y={0} className="legend-text">{s.label}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
