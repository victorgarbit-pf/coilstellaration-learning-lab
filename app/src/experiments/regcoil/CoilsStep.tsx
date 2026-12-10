/**
 * Step 5.2: from sheet to coils. The 12 current lines per field period (contours of REGCOIL's
 * total current potential) that CoilStellaration's pipeline cut, the 6 kept as unique coils, drawn
 * on the same red–blue Φ_sv colours as Step 5.1; then REGCOIL's strengths and limits in a few
 * sentences (formerly Step 5.3), with QUADCOIL as a further development. The fitted coils are
 * Chapter 3's first guess (reproduced to 2.5·10⁻⁷ m by this run) and lie within a few mm of
 * their lines, so only the lines are drawn.
 */

import { useMemo } from "react";
import { Section } from "../../components/Controls";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { exportedError, pct } from "../field-accuracy/accuracyData";
import { PotentialLegend, PotentialMap } from "./PotentialMap";
import { CHOSEN, LS, N_STORED, NFP, RC, contourCurves, contourPaths, solve, windingSurfaceView } from "./regcoilData";

const CONTOURS: ViewCoil[] = contourCurves().map((c) => ({ points: c.points, color: c.stored ? "#1a7334" : "#74b98a", radius: 0.008 }));

export function CoilsStep({ nav }: { nav: StepNav }) {
  const grid = solve(CHOSEN);
  const paths = useMemo(() => contourPaths(), []);
  const winding = useMemo(() => windingSurfaceView(grid, 1), [grid]);
  const fitMm = 1000 * Math.max(...RC.coils.max_distance_coil_to_its_contour_m);
  const cmp = RC.coils.comparison_with_dataset_coilset;
  const nTotal = 2 * N_STORED * NFP;
  const perCoil = RC.contours.coil_current_before_scaling_A;
  const err = exportedError("regcoil").max;
  return (
    <div className="split">
      <div className="viz">
        <PotentialMap grid={grid} streamlines={false} coils={paths} label="The current lines cut into coils, on the unrolled winding surface" />
        <PotentialLegend />
        <p className="hint">
          The winding surface of 5.1 unrolled (one field period), in the same colours, with the {2 * N_STORED} cut lines in
          green: the current flows along them, and they are equally spaced in current. Dark green: the {N_STORED} kept as the
          stored coils. Light green: the other {N_STORED}, which stellarator symmetry replaces by mirror images of the first.
        </p>
        <CoilViewport3D coils={CONTOURS} heatPlane={null} outerSurface={winding} height={340} />
        <p className="hint">
          The same lines round the whole torus. Each becomes one coil: the fitted coils stay within {fitMm.toFixed(1)} mm of
          their lines, so they would look the same. Drag to rotate.
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 5.2</p>
          <h2>From sheet to coils</h2>
          <p>
            The sheet current of 5.1 flows along lines on the winding surface: the level lines of the total potential (the
            colours plus the steady ramp round the torus), so they cross the colours. Cut the sheet along {2 * N_STORED} of
            those lines per field period, equally spaced in current, and replace each strip by one wire: each wire carries the
            same share of the current. That gives {nTotal} coils round the torus.
          </p>
        </header>

        <Section title="What CoilStellaration does">
          <ol className="bullets">
            <li>
              Cut {2 * N_STORED} current lines per field period ({nTotal} round the torus, as the requirement of {N_STORED} coils
              per half period asks). Each carries {(perCoil / 1e3).toFixed(1)} kA.
            </li>
            <li>Keep the first {N_STORED} as the stored coils; symmetry gives the rest (Step 2.3).</li>
            <li>
              Fit each with a Fourier series (Chapter 2). The fitted coils stay within {fitMm.toFixed(1)} mm of their lines.
            </li>
            <li>
              Scale all currents by one factor (to {(RC.coils.currents_A_after_scaling[0] / 1e3).toFixed(1)} kA each) so the
              field along the middle of the plasma averages 1 T.
            </li>
          </ol>
          <p className="hint">
            Run here with CoilStellaration's own pipeline and REGCOIL: the coils match the dataset's first guess to{" "}
            {(cmp.max_abs_coefficient_difference_m * 1e6).toFixed(2)} µm in every coefficient.
          </p>
        </Section>

        <Section title="The price of cutting">
          <p>
            The smooth sheet reaches a largest B·n of about{" "}
            {Math.round((100 * LS.max_Bnormal_T[CHOSEN]) / RC.net_currents.B_axis_estimate_T)}% of the field. The {nTotal} wires
            cut from it reach {pct(err)} (Chapter 3): a few wires are not a smooth sheet.
          </p>
          <p className="hint">
            The sheet's figure is REGCOIL's largest B·n against the field in the middle of the plasma; Chapter 3's metric
            divides by the local |B| on a finer grid. Comparable, not identical.
          </p>
        </Section>

        <Section title="Strengths and limits">
          <p>
            REGCOIL is fast: each try is one linear solve (this example tried {LS.lambda.length} values of λ), with one best
            answer and no starting guess. Its main weakness is <b>coil complexity</b>: the current lines, and so the coils,
            often wind and bend sharply, and nothing REGCOIL minimizes controls the bends.
          </p>
          <p>
            Current-potential methods have been developed further. <b>QUADCOIL</b> keeps the current potential but adds
            quadratic objectives and constraints, including a stand-in for curvature, and still solves quickly (Fu, Paul,
            Kaptanoglu and Bhattacharjee,{" "}
            <a href="https://arxiv.org/abs/2408.08267" target="_blank" rel="noreferrer">
              Nuclear Fusion 2025
            </a>
            ). In CoilStellaration, REGCOIL makes the first guess and DESC refines it (Chapter 6).
          </p>
        </Section>

        <Remember>REGCOIL cuts its sheet of current into coils along equally spaced current lines: a fast first guess, often too complex.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
