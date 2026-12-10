/** The four benchmark metrics of a coilset next to their targets, failing ones in red. */

import { METRICS, MetricKey, STRICT_TOLERANCE, violation } from "./constraintData";

export function MetricTable({ values, compare }: {
  values: Record<MetricKey, number>;
  /** Optional reference column, e.g. the first guess. */
  compare?: { label: string; values: Record<MetricKey, number> };
}) {
  return (
    <table className="metric-table constraint-table">
      <thead>
        <tr>
          <th scope="col">Benchmark metric</th>
          {compare && <th scope="col">{compare.label}</th>}
          <th scope="col">This coilset</th>
          <th scope="col">Target</th>
        </tr>
      </thead>
      <tbody>
        {METRICS.map((m) => {
          const v = values[m.key];
          const bad = violation(m, v) > STRICT_TOLERANCE;
          return (
            <tr key={m.key}>
              <th scope="row">{m.label}</th>
              {compare && <td>{m.format(compare.values[m.key])}</td>}
              <td className={bad ? "bad" : "ok"}>
                {m.format(v)} {bad ? "✗" : "✓"}
              </td>
              <td>
                {m.bound === "min" ? "≥" : "≤"} {m.format(m.target)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
