/**
 * Step 6.1: what DESC optimizes. CoilStellaration's objective (λ·length + (1−λ)·quadratic
 * flux) and constraints (coil_optimization_utils.optimize_filamentary_coilset, c60811b), with
 * the example's real λ and bounds, shown on the starting coilset.
 */

import { useMemo } from "react";
import { Section } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { StepLink } from "../../components/StepLink";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { ColorLegend } from "../../visualization/ColorLegend";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { displayField } from "../constraints/constraintData";
import { ERROR_SCALE, errorSurface } from "../field-accuracy/accuracyData";
import { drawCoils } from "../field-accuracy/accuracyData";
import { A, BOUNDS, H, LAMBDA, STEPS, coilsetAt } from "./descData";

const START = coilsetAt(0);
const S0 = STEPS[0].metrics;

export function ProblemStep({ nav }: { nav: StepNav }) {
  const surface = useMemo(() => errorSurface(displayField(START)), []);
  const coils: ViewCoil[] = useMemo(() => drawCoils(START).map((c) => ({ points: c.points, color: "#74b98a", radius: 0.008 })), []);
  const tex = (t: string) => <Equation display={false} tex={t} />;
  const c = H.settings.constraints;
  const rows = [
    { name: "Coil–coil distance", bound: `≥ ${BOUNDS.coilCoil.toFixed(3)} (${(100 * c.CoilSetMinDistance_lower_m).toFixed(1)} cm)`, start: `${S0.min_normalized_coil_to_coil_distance.toFixed(3)}` },
    { name: "Coil–plasma distance", bound: `≥ ${BOUNDS.coilPlasma.toFixed(3)} (${(100 * c.PlasmaCoilSetMinDistance_lower_m).toFixed(1)} cm)`, start: `${S0.min_normalized_coil_to_plasma_distance.toFixed(3)}` },
    { name: "Curvature", bound: `≤ ${BOUNDS.curvature.toFixed(3)} (${c["CoilCurvatureResidual_threshold_m-1"].toFixed(1)} m⁻¹)`, start: `${S0.max_normalized_coil_curvature.toFixed(2)}` },
    { name: "Sum of the currents", bound: "fixed at its start value", start: `${(STEPS[0].constraints.sum_coil_current_A[0] / 1e6).toFixed(2)} MA` },
  ];
  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={coils} heatPlane={null} surface={surface} height={400} />
        </div>
        <ColorLegend scale={ERROR_SCALE} displayFactor={100} label="B·n / |B| [%] on the boundary — blue: leaves, red: enters" />
        <p className="hint">
          The starting point: the first guess (Chapter 5), converted to Fourier order {(START.coil_x_n[0].length - 1) / 2}, the order the
          refined coilset uses. Largest field error {(100 * S0.max_normalized_field_error).toFixed(1)}%.
        </p>
        <table className="metric-table">
          <thead>
            <tr>
              <th scope="col">Constraint</th>
              <th scope="col">Bound (the example's requirements)</th>
              <th scope="col">At the start</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                <td>{r.bound}</td>
                <td>{r.start}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          Distances and curvature are normalized by the plasma's minor radius {tex("a")} = {(100 * A).toFixed(1)} cm, as in
          Chapter 4.
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 6.1</p>
          <h2>The refinement as an optimization problem</h2>
          <p>
            REGCOIL's coils are buildable but make the wrong field. DESC takes them as a starting point and moves every Fourier
            coefficient and current at once to reduce B·n, without breaking the engineering limits of Chapter 4.
          </p>
          <p>
            <StepLink to="c4-tradeoff">Step 4.3</StepLink> wrote coil design in general, as min … s.t. …, and left open how
            the limits are imposed. This is DESC's answer.
          </p>
        </header>

        <Section title="What is minimized">
          <Equation tex={String.raw`f = \lambda \cdot \text{coil length} \;+\; (1-\lambda)\int_{\text{boundary}} (\mathbf B\cdot\mathbf n)^2\, dA`} />
          <p>
            The second term is the <b>quadratic flux</b>: Chapter 3's B·n, squared and added up over the boundary. The first
            keeps coils from growing long and wiggly. Here {tex(String.raw`\lambda`)} = {LAMBDA.toFixed(3)}: one of the example's
            requirements, weighted heavily toward the field. (Each term is normalized and scaled by 0.1 in the code.)
          </p>
          <p className="hint">
            Coil length is part of DESC's loss, not of the benchmark: a prediction is scored only on the four targets of{" "}
            <StepLink to="c4-tradeoff">Step 4.3</StepLink>, so a shorter coilset scores no better.
          </p>
        </Section>

        <Section title="What must hold">
          <ul className="bullets">
            <li>The three limits of Chapter 4, with the example's requirements as bounds (table).</li>
            <li>The sum of the currents stays fixed. Otherwise switching the coils off would make B·n zero everywhere.</li>
          </ul>
          <p className="hint">
            The optimizer is an augmented Lagrangian method with BFGS steps: of Step 4.3's two options it takes the penalty
            one, with a weight that keeps growing while a constraint stays broken. Constraints can be slightly broken along the way, and are pushed back over the
            iterations.
          </p>
        </Section>

        <Remember>DESC minimizes a mix of coil length and B·n² over the boundary, with the engineering limits as constraints.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
