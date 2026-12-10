/**
 * Step 7.4: ML approaches. What CoilStellaration ships (supervised baselines, optional DESC
 * refinement in the quick-check script) is kept apart from research ideas, which nobody has
 * tested here. One measured fact motivates the ideas: equal coefficient errors can score
 * very differently.
 */

import { useEffect, useState } from "react";
import { Section } from "../../components/Controls";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { CandidateKind, candidateCoils, coefficientRms, scoreCandidate } from "./challengeData";

const PAIRS: { label: string; kind: CandidateKind; p: number }[][] = [
  [
    { label: "Refined × 0.99", kind: "scaled", p: 0.99 },
    { label: "Refined × 1.01", kind: "scaled", p: 1.01 },
  ],
  [
    { label: "Blend t = 0.90", kind: "blend", p: 0.9 },
    { label: "Blend t = 1.10", kind: "blend", p: 1.1 },
  ],
];

function SameErrorTable() {
  const [rows, setRows] = useState<{ label: string; rms: number; S: number }[][] | null>(null);
  useEffect(() => {
    const id = window.setTimeout(
      () => setRows(PAIRS.map((pair) => pair.map((c) => ({ label: c.label, rms: coefficientRms(candidateCoils(c.kind, c.p)), S: scoreCandidate(c.kind, c.p).score.aggregate })))),
      50,
    );
    return () => window.clearTimeout(id);
  }, []);
  if (!rows) return <p className="hint">Scoring…</p>;
  return (
    <table className="metric-table">
      <thead>
        <tr>
          <th scope="col">Prediction</th>
          <th scope="col">RMS coefficient error vs refined</th>
          <th scope="col">score S</th>
        </tr>
      </thead>
      {rows.map((pair, i) => (
        <tbody key={i} className="pair">
          {pair.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{(1000 * r.rms).toFixed(2)} mm</td>
              <td>{r.S.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

function Pipeline() {
  const box = (x: number, w: number, label: string, cls = "") => (
    <g>
      <rect x={x} y={20} width={w} height={44} rx={6} className={`ap-box ${cls}`} />
      <text x={x + w / 2} y={46} textAnchor="middle" className="ap-text">{label}</text>
    </g>
  );
  const arrow = (x1: number, x2: number) => <line x1={x1} x2={x2 - 4} y1={42} y2={42} className="ap-arrow" markerEnd="url(#ap-arrow)" />;
  return (
    <svg className="illustration" viewBox="0 0 600 100" role="img" aria-label="Boundary and requirements go into the model, which returns a coilset; DESC computes its metrics and the benchmark scores them">
      <defs>
        <marker id="ap-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" className="ap-arrowhead" />
        </marker>
      </defs>
      {box(0, 120, "boundary + targets", "target")}
      {arrow(120, 150)}
      {box(150, 100, "your model", "model")}
      {arrow(250, 280)}
      {box(280, 90, "coilset", "coil")}
      {arrow(370, 400)}
      {box(400, 90, "4 metrics")}
      {arrow(490, 520)}
      {box(520, 78, "score S")}
      <text x={200} y={86} textAnchor="middle" className="ill-label small">what you build</text>
      <text x={485} y={86} textAnchor="middle" className="ill-label small">fixed by the benchmark (7.2)</text>
    </svg>
  );
}

export function ApproachesStep({ nav }: { nav: StepNav }) {
  return (
    <div className="split">
      <div className="viz">
        <Pipeline />
        <h3 className="viz-title">Same coefficient error, different score</h3>
        <SameErrorTable />
        <p className="hint">
          Each pair is equally far from the refined coilset in its Fourier coefficients, so a loss that compares coefficients
          (mean squared error) rates the two the same. The score does not: shrinking the coils by 1% brings them closer to
          the plasma and bends them more sharply, growing them by 1% brings neighbouring coils closer; the field error rises
          by different amounts each way.
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 7.4</p>
          <h2>How to attack it</h2>
          <p>
            Two kinds of approach are listed here, kept apart on purpose: what the CoilStellaration repository ships and
            documents, and research ideas that are open questions. None of the ideas has been tried in this course.
          </p>
        </header>

        <Section title="In the repository">
          <ul className="bullets">
            <li>
              <span className="tag established">baseline</span> <b>Direct supervised prediction.</b> Neural networks take the
              boundary coefficients and the targets and output the coil coefficients and currents. The training loss is the
              mean squared error against the reference refined coilset (<code>train.py</code>). Lengths are divided by the
              boundary's major radius first. Eight model kinds: <code>mlp</code>, <code>res_mlp</code> and their ensembles for{" "}
              <b>fixed_shape</b>; <code>per_coil</code>, <code>masked</code> and their ensembles for <b>variable_shape</b>. One
              trained <code>mlp</code> checkpoint (fixed_shape) is bundled.
            </li>
            <li>
              <span className="tag established">diagnostic</span> <b>Prediction, then optimization.</b> The local quick-check
              script can refine a prediction with a few DESC iterations before scoring, starting from either the model's output
              or the first guess. This shows how much a model's prediction speeds up the optimization. The official Space
              scores the prediction as it is.
            </li>
          </ul>
        </Section>

        <Section title="Research ideas (not in the repository)">
          <ul className="bullets">
            <li>
              <span className="tag idea">idea</span> <b>Physics-informed objectives.</b> Train on the quantities that are
              scored: field error from Biot–Savart (Chapters 2–3) and the four metrics (Chapter 4), all differentiable. The table
              “Same coefficient error, different score” shows what a coefficient loss misses.
            </li>
            <li>
              <span className="tag idea">idea</span> <b>Constraint-aware models.</b> The targets are inputs, so outputs could be
              penalized or projected when they would break a target, rather than only fitted to one reference answer.
            </li>
            <li>
              <span className="tag idea">idea</span> <b>Residual learning.</b> Predict the change from the first guess
              (Chapter 5) to the refined coilset. A submitted model receives only the boundary and the targets, so it would have
              to produce the first guess itself.
            </li>
            <li>
              <span className="tag idea">idea</span> <b>Equivariant architectures.</b> Build the symmetries into the network: the
              field periods, stellarator symmetry and the order of coils along a period, as the normalization by major radius
              already does for size.
            </li>
            <li>
              <span className="tag idea">idea</span> <b>Generative models.</b> Coil design can have several good answers for one
              boundary. A model could propose several coilsets, then keep the best-scoring one.
            </li>
            <li>
              <span className="tag idea">idea</span> <b>Learned initializations.</b> Train for the starting point that lets
              DESC (Chapter 6) reach the targets in the fewest iterations; the quick-check script's refinement option already
              measures this.
            </li>
          </ul>
        </Section>

        <Remember>The score is about the field and the four metrics, not coefficients: equal coefficient errors can score very differently.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
