/**
 * Step 6.3: where the run ends. The 40-iteration re-run's final coilset next to the dataset's
 * refined coilset (CoilStellaration's default allows 500 iterations): what it reached and what
 * it did not, with the metrics all computed by the same CoilStellaration call.
 */

import { useState } from "react";
import { Section, Segmented } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { COILSETS, PLAIN_SURFACE, drawCoils } from "../field-accuracy/accuracyData";
import { BOUNDS, DATASET, FINAL, H, START, STEPS, coilsetAt } from "./descData";

type Show = "both" | "run" | "dataset";
const RUN: ViewCoil[] = drawCoils(coilsetAt(STEPS.length - 1)).map((c) => ({ points: c.points, color: "#1a7334", radius: 0.008 }));
const REF: ViewCoil[] = drawCoils(COILSETS.desc.data).map((c) => ({ points: c.points, color: "#9aa0a6", radius: 0.006 }));

const rows: { label: string; key: keyof typeof FINAL; fmt: (v: number) => string; bound?: string }[] = [
  { label: "Largest field error", key: "max_normalized_field_error", fmt: (v) => `${(100 * v).toFixed(1)}%` },
  { label: "Mean field error", key: "mean_normalized_field_error", fmt: (v) => `${(100 * v).toFixed(2)}%` },
  { label: "Coil–coil distance (normalized)", key: "min_normalized_coil_to_coil_distance", fmt: (v) => v.toFixed(3), bound: `≥ ${BOUNDS.coilCoil.toFixed(3)}` },
  { label: "Coil–plasma distance (normalized)", key: "min_normalized_coil_to_plasma_distance", fmt: (v) => v.toFixed(3), bound: `≥ ${BOUNDS.coilPlasma.toFixed(3)}` },
  { label: "Curvature (normalized)", key: "max_normalized_coil_curvature", fmt: (v) => v.toFixed(2), bound: `≤ ${BOUNDS.curvature.toFixed(2)}` },
  { label: "Total coil length", key: "total_coil_length_m", fmt: (v) => `${v.toFixed(2)} m` },
];

export function ResultStep({ nav }: { nav: StepNav }) {
  const [show, setShow] = useState<Show>("both");
  const tex = (t: string) => <Equation display={false} tex={t} />;
  const geo = H.comparison_with_dataset.coefficients_and_geometry;
  const warm = H.comparison_with_dataset.warm_start_vs_dataset;
  const coils = show === "run" ? RUN : show === "dataset" ? REF : [...REF, ...RUN];
  const over = (key: keyof typeof FINAL, v: number) =>
    (key === "max_normalized_coil_curvature" && v > BOUNDS.curvature * 1.001) ||
    (key === "min_normalized_coil_to_coil_distance" && v < BOUNDS.coilCoil * 0.999) ||
    (key === "min_normalized_coil_to_plasma_distance" && v < BOUNDS.coilPlasma * 0.999);
  return (
    <div className="split">
      <div className="viz">
        <CoilViewport3D coils={coils} heatPlane={null} surface={PLAIN_SURFACE} height={380} />
        <div className="viz-controls">
          <Segmented<Show>
            label="Show"
            value={show}
            options={[
              { value: "both", label: "Both" },
              { value: "run", label: "This run, step 40" },
              { value: "dataset", label: "Dataset's refined coilset" },
            ]}
            onChange={setShow}
          />
        </div>
        <p className="hint">Green: this run after 40 iterations. Grey: the dataset's refined coilset (Chapters 3–4).</p>
        <table className="metric-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">Start (first guess)</th>
              <th scope="col">This run, step 40</th>
              <th scope="col">Dataset's refined</th>
              <th scope="col">Bound</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                <td>{r.fmt(START[r.key])}</td>
                <td className={over(r.key, FINAL[r.key]) ? "bad" : ""}>{r.fmt(FINAL[r.key])}</td>
                <td>{r.fmt(DATASET[r.key])}</td>
                <td>{r.bound ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">All three columns computed with the same CoilStellaration metrics call on the example's equilibrium.</p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 6.3</p>
          <h2>Where the run ends, and where the dataset's ended</h2>
          <p>
            This re-run stopped after 40 iterations (DESC: "{H.solve_results.message}"). CoilStellaration's default allows 500:
            at this run's pace ({Math.round(H.provenance.optimizer_wall_time_s)} s for 40 on a laptop CPU), about an hour and a
            half; the dataset does not record how many its own run used. So this run is
            a partial version of the same optimization, and it is shown as such.
          </p>
        </header>

        <Section title="How far it got">
          <ul className="bullets">
            <li>
              <b>Field error:</b> {(100 * START.max_normalized_field_error).toFixed(1)}% → {(100 * FINAL.max_normalized_field_error).toFixed(1)}%. The
              dataset's refined coilset reaches {(100 * DATASET.max_normalized_field_error).toFixed(1)}%: this run is still{" "}
              {(FINAL.max_normalized_field_error / DATASET.max_normalized_field_error).toFixed(1)} times worse at the worst point.
            </li>
            <li>
              <b>Coil shapes:</b> not yet the dataset's refined coils. The largest gap between a coil and its dataset
              counterpart fell from {warm.max_hausdorff_distance_normalized.toFixed(2)} to{" "}
              {geo.max_hausdorff_distance_normalized.toFixed(2)} (normalized by the minor radius {tex("a")}).
            </li>
            <li>
              <b>Constraints:</b> the curvature is still slightly over its limit; the optimizer had not finished pushing it back.
            </li>
          </ul>
        </Section>

        <Section title="What this means for the benchmark">
          <p>
            The refined coilsets that set the benchmark targets (Chapter 4) are the end points of runs like this one: hundreds
            of iterations, each needing the field on the whole boundary and its derivatives. That cost, for every boundary, is
            why a model that predicts good coils directly, or a better starting point for this optimizer, is worth having
            (Chapter 7).
          </p>
        </Section>

        <Remember>The refined coilsets come from long, expensive optimizations, which is why a fast ML model is worth having.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
