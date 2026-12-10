/**
 * Step 7.2: scoring one prediction. The coilsets of Chapters 3–4 (first guess, refined, the
 * blends and scalings) are scored against the example's targets exactly as CoilStellaration's
 * benchmark/scoring.py does: violation → soft score → geometric mean.
 */

import { useDeferredValue, useMemo, useState } from "react";
import { Section, Segmented, Slider } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { DIRECTIONS, SETTINGS } from "../../benchmark/scoring";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { METRIC, MetricKey } from "../constraints/constraintData";
import { PLAIN_SURFACE } from "../field-accuracy/accuracyData";
import { CandidateKind, FIELD_OF, KEYS, N_COILS, TARGET, scoreCandidate } from "./challengeData";

const SHORT: Record<MetricKey, string> = { coil_to_coil: "coil–coil", coil_to_plasma: "coil–plasma", curvature: "curvature", field_error: "field error" };
const V_MAX = 0.6;

/** s = exp(−v/α) for both tolerances, with the four metrics placed on their curves. */
function SoftScorePlot({ points }: { points: { key: MetricKey; v: number; s: number; bad: boolean }[] }) {
  const W = 460, H = 210, L = 42, R = 14, T = 12, B = 34;
  const x = (v: number) => L + (Math.min(v, V_MAX) / V_MAX) * (W - L - R);
  const y = (s: number) => T + (1 - s) * (H - T - B);
  const curve = (alpha: number) => Array.from({ length: 121 }, (_, i) => (i / 120) * V_MAX).map((v) => `${x(v).toFixed(1)},${y(Math.exp(-v / alpha)).toFixed(1)}`).join(" ");
  // Markers that land on the same spot (all the met targets sit at v = 0) share one label.
  const groups: { v: number; s: number; bad: boolean; keys: MetricKey[] }[] = [];
  for (const p of points) {
    const g = groups.find((q) => Math.abs(x(q.v) - x(p.v)) < 3 && Math.abs(y(q.s) - y(p.s)) < 3);
    if (g) g.keys.push(p.key);
    else groups.push({ v: p.v, s: p.s, bad: p.bad, keys: [p.key] });
  }
  return (
    <svg className="score-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Soft score against violation for the two tolerances, with the four metrics of this coilset">
      {[0, 0.25, 0.5, 0.75, 1].map((s) => (
        <g key={s}>
          <line x1={L} x2={W - R} y1={y(s)} y2={y(s)} className="grid" />
          <text x={L - 6} y={y(s) + 4} textAnchor="end" className="tick">{s}</text>
        </g>
      ))}
      {[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((v) => (
        <text key={v} x={x(v)} y={H - B + 16} textAnchor="middle" className="tick">{v}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="axis-label">violation v (relative to the target)</text>
      <text x={12} y={T + 4} className="axis-label">s</text>
      <polyline points={curve(0.1)} className="soft-curve" />
      <polyline points={curve(0.25)} className="soft-curve wide" />
      <g transform={`translate(${W - R - 190}, ${T + 14})`}>
        <line x1={0} x2={22} y1={-4} y2={-4} className="soft-curve" />
        <text x={28} y={0} className="curve-label">α = 0.1: distances, curvature</text>
        <line x1={0} x2={22} y1={14} y2={14} className="soft-curve wide" />
        <text x={28} y={18} className="curve-label">α = 0.25: field error</text>
      </g>
      {groups.map((g) => {
        const cx = x(g.v), cy = y(g.s), off = g.v > V_MAX;
        const names = g.keys.map((k) => SHORT[k]).join(", ");
        const label = off ? `${names}: v = ${g.v.toFixed(2)} →` : g.v === 0 ? `${names}: met` : names;
        return (
          <g key={g.keys.join()}>
            <circle cx={cx} cy={cy} r={5} className={g.bad ? "score-dot bad" : "score-dot"} />
            <text x={off ? cx - 8 : cx + 8} y={off ? cy - 9 : g.v === 0 ? cy + 4 : cy - 8} textAnchor={off ? "end" : "start"} className={g.bad ? "dot-label bad" : "dot-label"}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const fmtV = (v: number) => (v === 0 ? "0" : v === Infinity ? "∞" : v < 1e-3 ? v.toExponential(1) : v.toFixed(3));
const fmtS = (s: number) => (s === 0 ? "0" : s < 1e-3 ? s.toExponential(1) : s.toFixed(3));

export function ScoringStep({ nav }: { nav: StepNav }) {
  const [kind, setKind] = useState<CandidateKind>("first");
  const [t, setT] = useState(0.9);
  const [k, setK] = useState(1.01);
  const [nCoils, setNCoils] = useState(String(N_COILS));
  const param = kind === "blend" ? t : kind === "scaled" ? k : kind === "refined" ? 1 : 0;
  const shown = useDeferredValue(`${kind}:${param}`);
  const busy = shown !== `${kind}:${param}`;
  const [sk, sp] = shown.split(":");
  const { measured, score } = useMemo(() => scoreCandidate(sk as CandidateKind, Number(sp), Number(nCoils)), [sk, sp, nCoils]);
  const coils: ViewCoil[] = useMemo(() => measured.coils.map((c) => ({ points: c.points, color: "#1a7334", radius: 0.008 })), [measured]);
  const tex = (s: string) => <Equation display={false} tex={s} />;

  const points = KEYS.map((key) => {
    const f = FIELD_OF[key];
    const v = score.violations[f];
    return { key, v: Number.isFinite(v) ? v : 99, s: score.softScores[f], bad: v > SETTINGS.strict_feasibility_tolerance };
  });

  return (
    <div className="split">
      <div className="viz">
        <CoilViewport3D coils={coils} heatPlane={null} surface={PLAIN_SURFACE} height={300} />
        <div className="viz-controls">
          <Segmented<CandidateKind>
            label="Prediction"
            value={kind}
            options={[
              { value: "first", label: "First guess" },
              { value: "refined", label: "Refined" },
              { value: "blend", label: "Blend" },
              { value: "scaled", label: "Scaled" },
            ]}
            onChange={setKind}
          />
          {kind === "blend" && <Slider label="First guess → refined → beyond" value={t} min={0} max={1.2} step={0.05} onChange={setT} display={`t = ${t.toFixed(2)}`} />}
          {kind === "scaled" && <Slider label="Refined coils scaled by" value={k} min={0.95} max={1.05} step={0.01} onChange={setK} display={`× ${k.toFixed(2)}`} />}
          <Segmented
            label="Coils returned"
            value={nCoils}
            options={[
              { value: String(N_COILS), label: `${N_COILS} (as required)` },
              { value: String(N_COILS - 1), label: `${N_COILS - 1}` },
            ]}
            onChange={setNCoils}
          />
        </div>
        {busy && <p className="hint">Computing the four metrics…</p>}
        <table className="metric-table score-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">achieved g</th>
              <th scope="col">target τ</th>
              <th scope="col">violation v</th>
              <th scope="col">α</th>
              <th scope="col">soft score s</th>
            </tr>
          </thead>
          <tbody>
            {KEYS.map((key) => {
              const f = FIELD_OF[key], m = METRIC[key], v = score.violations[f];
              const bad = v > SETTINGS.strict_feasibility_tolerance;
              return (
                <tr key={key}>
                  <th scope="row">{m.label}</th>
                  <td>{m.format(measured.values[key])}</td>
                  <td>
                    {DIRECTIONS[f] === "lower_bound" ? "≥" : "≤"} {m.format(TARGET[f])}
                  </td>
                  <td className={bad ? "bad" : ""}>{fmtV(v)}</td>
                  <td>{SETTINGS.tolerances[f]}</td>
                  <td className={bad ? "bad" : ""}>{fmtS(score.softScores[f])}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="score-summary">
          <div>
            <span className="score-label">Score S</span>
            <span className="score-value">{score.aggregate.toFixed(3)}</span>
          </div>
          <div>
            <span className="score-label">Strictly feasible</span>
            <span className={score.strictlyFeasible ? "score-value ok" : "score-value bad"}>{score.strictlyFeasible ? "yes ✓" : "no ✗"}</span>
          </div>
        </div>
        {score.wrongCoilCount && <p className="hint bad">Wrong number of coils: every metric counts as infinitely violated, and the score is 0.</p>}
        <SoftScorePlot points={points} />
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>The scoring is CoilStellaration's.</b> Same formulas and default settings as <code>benchmark/scoring.py</code>{" "}
              and <code>scoring_types.py</code> (tested).
            </li>
            <li>
              <b>The metrics are computed here.</b> The benchmark evaluates them with DESC on the example's equilibrium; here
              they are computed as in Chapter 4, equal to the exported values for the first guess and the refined coilset
              (tested). Blends and scalings are illustrative predictions, not outputs of a model.
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 7.2</p>
          <h2>Scoring a prediction: four numbers, one score</h2>
          <p>
            The benchmark computes the four metrics of Chapter 4 on the predicted coilset and compares them with the targets
            (here the refined coilset's own metrics). Three stages turn them into one score between 0 and 1. Only these
            four count, with the coil count: not coil length, and not how close the coils are to the dataset's.
          </p>
        </header>

        <Section title="1. Violation">
          <p>How far past its target each metric is, relative to the target; 0 if the target is met:</p>
          <Equation tex={String.raw`v = \max\!\Big(0,\ \frac{g - \tau}{|\tau|}\Big)\ \text{for an upper bound (}g \le \tau\text{)}`} />
          <Equation tex={String.raw`v = \max\!\Big(0,\ \frac{\tau - g}{|\tau|}\Big)\ \text{for a lower bound (}g \ge \tau\text{)}`} />
          <p className="hint">g: the achieved value, τ: the target.</p>
        </Section>

        <Section title="2. Soft score">
          <Equation tex={String.raw`s = e^{-v/\alpha}`} />
          <p>
            A violation of {tex(String.raw`\alpha`)} cuts the score to {tex("1/e \\approx 0.37")}. {tex(String.raw`\alpha`)} is 0.1
            for the distances and the curvature, 0.25 for the field error: a 25% excess field error costs as much as a 10%
            shortfall in distance. CoilStellaration calls these values "physics judgment, not tuned".
          </p>
        </Section>

        <Section title="3. One score per prediction">
          <Equation tex={String.raw`S = \big(s_1\, s_2\, s_3\, s_4\big)^{1/4}`} />
          <p>
            A geometric mean: one metric near 0 pulls the whole score near 0. Separately, a prediction is{" "}
            <b>strictly feasible</b> if every violation is at most 0.1% (to absorb numerical noise).
          </p>
        </Section>

        <Section title="Try">
          <ul className="bullets">
            <li>
              <b>First guess.</b> Three targets met with room to spare, but the field error is 7.2 times its target: v = 6.21,
              s ≈ 2 × 10⁻¹¹, and S = 0.002. Buildable coils that make the wrong field score nothing.
            </li>
            <li>
              <b>Blend, t = 0.90:</b> only the field error misses (4.2%), S = 0.59. <b>t = 1.10:</b> all four miss, each
              narrowly, S = 0.69. The soft score rewards near misses. Neither is strictly feasible.
            </li>
            <li>
              <b>Scaled × 1.01:</b> S = 0.77, close to the targets but not on them. Only the refined coilset scores 1.
            </li>
            <li>
              <b>Return {N_COILS - 1} coils:</b> the score is 0, whatever the metrics.
            </li>
          </ul>
        </Section>

        <Remember>The four metrics are combined by a geometric mean, so one badly missed metric sinks the score.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
