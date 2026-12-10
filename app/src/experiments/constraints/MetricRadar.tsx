/**
 * Step 4.3's radar chart: one axis per benchmark metric, all oriented so that outward is better.
 *
 * Each axis shows the margin relative to the target: value / target for a lower bound (the
 * distances), target / value for an upper bound (curvature, field error). The target is 1 on
 * every axis (the dashed polygon); a coilset meets all four targets when its polygon lies on or
 * outside it. Values are clamped to [0, R_MAX]. Rendering only; the numbers come from
 * constraintData (computed as CoilStellaration does, tested there).
 */

import { METRICS, MetricKey, STRICT_TOLERANCE, violation } from "./constraintData";

const R_MAX = 1.5;
const SIZE = 340, C = SIZE / 2, R = 118;
/** Axis order round the chart (clockwise from the top). */
const ORDER: MetricKey[] = ["field_error", "curvature", "coil_to_plasma", "coil_to_coil"];
const SHORT: Record<MetricKey, string> = {
  field_error: "Field error",
  curvature: "Curvature",
  coil_to_plasma: "Coil to plasma",
  coil_to_coil: "Coil to coil",
};

const info = (k: MetricKey) => METRICS.find((m) => m.key === k)!;

/** Margin relative to the target, outward = better. */
export function margin(k: MetricKey, value: number): number {
  const m = info(k);
  const r = m.bound === "min" ? value / m.target : m.target / value;
  return Math.max(0, Math.min(R_MAX, Number.isFinite(r) ? r : R_MAX));
}

const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / ORDER.length;
const point = (i: number, r: number): [number, number] => [C + (R * r * Math.cos(angle(i))) / R_MAX, C + (R * r * Math.sin(angle(i))) / R_MAX];
const poly = (rs: number[]) => rs.map((r, i) => point(i, r).map((v) => v.toFixed(1)).join(",")).join(" ");

export function MetricRadar({ first, current, currentLabel }: {
  first: Record<MetricKey, number>;
  current: Record<MetricKey, number>;
  currentLabel: string;
}) {
  const cur = ORDER.map((k) => margin(k, current[k]));
  const fails = ORDER.map((k) => violation(info(k), current[k]) > STRICT_TOLERANCE);
  return (
    <figure className="metric-radar">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Radar chart of the four benchmark metrics relative to their targets, for ${currentLabel} and the first guess`}>
        {[0.5, 1.5].map((r) => (
          <polygon key={r} points={poly(ORDER.map(() => r))} className="radar-ring" />
        ))}
        {ORDER.map((_, i) => {
          const [x, y] = point(i, R_MAX);
          return <line key={i} x1={C} y1={C} x2={x} y2={y} className="radar-axis" />;
        })}
        <polygon points={poly(ORDER.map(() => 1))} className="radar-target" />
        <polygon points={poly(ORDER.map((k) => margin(k, first[k])))} className="radar-first" />
        <polygon points={poly(cur)} className="radar-current" />
        {cur.map((r, i) => {
          const [x, y] = point(i, r);
          return <circle key={i} cx={x} cy={y} r={4.5} className={fails[i] ? "radar-dot bad" : "radar-dot"} />;
        })}
        {ORDER.map((k, i) => {
          const [x, y] = point(i, R_MAX + 0.2);
          const anchor = Math.abs(Math.cos(angle(i))) < 0.3 ? "middle" : Math.cos(angle(i)) > 0 ? "end" : "start";
          const m = info(k);
          const dy = Math.sin(angle(i)) < -0.5 ? -14 : Math.sin(angle(i)) > 0.5 ? 6 : -6;
          const xx = anchor === "end" ? Math.min(x + 30, SIZE - 2) : anchor === "start" ? Math.max(x - 30, 2) : x;
          return (
            <text key={k} x={xx} y={y + dy} textAnchor={anchor} className="radar-label">
              <tspan x={xx} className={fails[i] ? "bad" : ""}>{SHORT[k]}: {m.format(current[k])}</tspan>
              <tspan x={xx} dy={13} className="radar-target-text">
                target {m.bound === "min" ? "≥" : "≤"} {m.format(m.target)}
              </tspan>
            </text>
          );
        })}
        <text x={C + 4} y={point(0, 1)[1] - 4} className="radar-ring-label">target</text>
      </svg>
      <figcaption className="legend-line">
        <span className="swatch-radar current" /> {currentLabel} · <span className="swatch-radar first" /> first guess ·{" "}
        <span className="swatch-radar target" /> target · outward = more margin · red dot: misses its target
      </figcaption>
    </figure>
  );
}
