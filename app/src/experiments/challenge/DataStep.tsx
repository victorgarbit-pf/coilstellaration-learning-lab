/**
 * Step 7.3: the dataset, the two tracks, the three strata and how a whole eval set is scored
 * (CoilStellaration README "Run the benchmark" and "Datasets"; data_utils.py; scoring.py
 * aggregate_instances).
 */

import { useEffect, useState } from "react";
import { Section } from "../../components/Controls";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { InstanceScore, aggregateInstances } from "../../benchmark/scoring";
import { NFP } from "../field-accuracy/accuracyData";
import { CandidateKind, N_COILS, ROW, scoreCandidate } from "./challengeData";

const NFPS = [2, 3, 4, 5];
const COUNTS = [4, 5, 6, 7, 8];

/** The five predictions of the toy eval set (all scored on this one example). */
const TOY: { label: string; kind: CandidateKind; p: number }[] = [
  { label: "First guess", kind: "first", p: 0 },
  { label: "Blend t = 0.90", kind: "blend", p: 0.9 },
  { label: "Blend t = 1.10", kind: "blend", p: 1.1 },
  { label: "Refined × 1.01", kind: "scaled", p: 1.01 },
  { label: "Refined", kind: "refined", p: 1 },
];

function TrackGrid() {
  return (
    <table className="track-grid" aria-label="Field periods and coils per half period covered by each track">
      <thead>
        <tr>
          <th scope="col">NFP \ coils</th>
          {COUNTS.map((c) => (
            <th scope="col" key={c}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {NFPS.map((n) => (
          <tr key={n}>
            <th scope="row">{n}</th>
            {COUNTS.map((c) => {
              const fixed = n === 3 && c === 5;
              const here = n === NFP && c === N_COILS;
              return (
                <td key={c} className={fixed ? "fixed" : "variable"}>
                  {fixed ? "fixed" : ""}
                  {here && <span className="here">this example</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ToyEvalSet() {
  const [scores, setScores] = useState<InstanceScore[] | null>(null);
  useEffect(() => {
    // About a second of metric computations: let the page paint first.
    const id = window.setTimeout(() => setScores(TOY.map((c) => scoreCandidate(c.kind, c.p).score)), 50);
    return () => window.clearTimeout(id);
  }, []);
  if (!scores) return <p className="hint">Scoring five predictions…</p>;
  const a = aggregateInstances(scores);
  return (
    <div className="toy-eval">
      <table className="metric-table">
        <thead>
          <tr>
            <th scope="col">Prediction</th>
            <th scope="col">S</th>
            <th scope="col">strictly feasible</th>
          </tr>
        </thead>
        <tbody>
          {TOY.map((c, i) => (
            <tr key={c.label}>
              <th scope="row">{c.label}</th>
              <td>{scores[i].aggregate.toFixed(3)}</td>
              <td className={scores[i].strictlyFeasible ? "ok" : "bad"}>{scores[i].strictlyFeasible ? "✓" : "✗"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="metric-table">
        <thead>
          <tr>
            <th scope="col">Diagnostic over the set</th>
            <th scope="col">value</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">strict_feasibility (ranks first)</th>
            <td>{a.strict_feasibility.toFixed(2)}</td>
          </tr>
          <tr>
            <th scope="row">mean (ranks second)</th>
            <td>{a.mean.toFixed(3)}</td>
          </tr>
          <tr>
            <th scope="row">median</th>
            <td>{a.median.toFixed(3)}</td>
          </tr>
          <tr>
            <th scope="row">p10 (10th percentile)</th>
            <td>{a.p10.toFixed(3)}</td>
          </tr>
          <tr>
            <th scope="row">feasibility_rate_0p9 (share with S ≥ 0.9)</th>
            <td>{a.feasibility_rate_0p9.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function DataStep({ nav }: { nav: StepNav }) {
  return (
    <div className="split">
      <div className="viz">
        <h3 className="viz-title">Two tracks</h3>
        <TrackGrid />
        <p className="hint">
          The <b>fixed_shape</b> track uses one cell only: NFP 3 with 5 coils per half period, across many boundaries. The{" "}
          <b>variable_shape</b> track spans NFP 2–5 and 4–8 coils per half period. This example (NFP {NFP}, {N_COILS} coils) is
          labelled <code>variable_shape_track = {String(ROW["benchmark/variable_shape_track"])}</code>,{" "}
          <code>fixed_shape_track = {String(ROW["benchmark/fixed_shape_track"])}</code>.
        </p>

        <h3 className="viz-title">Three strata</h3>
        <svg className="strata" viewBox="0 0 460 70" role="img" aria-label="Rows split into three equal thirds by the mean field error of their reference coilset">
          {[
            ["tight", "lowest field error: hardest targets"],
            ["medium", ""],
            ["loose", "highest: easiest"],
          ].map(([name, note], i) => (
            <g key={name}>
              <rect x={10 + i * 147} y={10} width={143} height={26} className={`stratum s${i}`} />
              <text x={10 + i * 147 + 71} y={28} textAnchor="middle" className="stratum-name">{name}</text>
              <text x={10 + i * 147 + 71} y={52} textAnchor="middle" className="ill-label small">{note}</text>
            </g>
          ))}
          <text x={230} y={67} textAnchor="middle" className="ill-label small">rows sorted by their reference coilset's mean field error, cut into thirds (schematic)</text>
        </svg>
        <p className="hint">
          This example is in stratum <code>{ROW["benchmark/stratification"]}</code>.
        </p>

        <h3 className="viz-title">Scoring a whole eval set: a toy example</h3>
        <p className="hint">
          Five of the predictions from Step 7.2, treated as if they were five instances of an eval set (they all belong to
          this one example, so this only illustrates the arithmetic).
        </p>
        <ToyEvalSet />
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 7.3</p>
          <h2>The dataset, the tracks and the leaderboard</h2>
          <p>
            The benchmark is built from two public Hugging Face datasets: <code>proxima-fusion/constellaration</code> holds the
            plasma boundaries and their equilibria, and <code>proxima-fusion/coilstellaration</code> holds, for each boundary
            and set of requirements, the first-guess and refined coilsets and their metrics, split into <b>train</b> and{" "}
            <b>eval</b>. The example used in this course is one training row.
          </p>
        </header>

        <Section title="Train and eval">
          <ul className="bullets">
            <li>Train rows come with the reference refined coilset: the answer a supervised model learns from.</li>
            <li>
              Eval rows are the scored ones. Their targets are the reference coilset's metrics, as in Chapter 4; the
              benchmark Space runs the submitted model on them.
            </li>
          </ul>
        </Section>

        <Section title="Tracks and strata">
          <p>
            Two tracks are scored separately, and a model declares which it supports. <b>fixed_shape</b> is the natural
            starting point: the number of field periods and of coils never changes. In <b>variable_shape</b> both change from
            row to row, so the model must return a different number of coils for different rows.
          </p>
          <p>
            Each row is also in one of three <b>strata</b>: thirds of the dataset by how low a field error the data-generation
            pipeline reached. <b>tight</b> rows have the lowest, so their targets are the hardest to match.
          </p>
        </Section>

        <Section title="The leaderboard">
          <p>
            Per-instance scores S become five diagnostics over the eval set. The leaderboard ranks by{" "}
            <b>strict_feasibility</b> (the share of instances meeting all four targets within 0.1%), then by the <b>mean</b>{" "}
            S. Its headline view pools all three strata; each track has its own table.
          </p>
          <p className="hint">
            CoilStellaration asks that numbers quoted outside the leaderboard name the track and the stratum, e.g.{" "}
            <code>fixed_shape / tight / mean = …</code>.
          </p>
        </Section>

        <Remember>There are two tracks: fixed_shape (NFP 3, 5 coils) and variable_shape (NFP 2–5, 4–8 coils), scored separately.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
