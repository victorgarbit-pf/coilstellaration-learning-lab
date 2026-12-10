/**
 * Step 4.3: the trade-off and the benchmark targets. All four metrics for the first guess,
 * the refined coilset, and coilsets on the straight line between them,
 * against the targets CoilStellaration's benchmark gives a model for this boundary.
 */

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Section, Slider } from "../../components/Controls";
import { CodeBlock } from "../../components/CodeBlock";
import { Equation } from "../../components/Equation";
import { StepLink } from "../../components/StepLink";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { ColorLegend } from "../../visualization/ColorLegend";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { ERROR_SCALE, errorSurface } from "../field-accuracy/accuracyData";
import { MetricRadar } from "./MetricRadar";
import { GENERATION_REQUIREMENTS, METRICS, Measured, blendedCoils, displayField, measure, measuredStored } from "./constraintData";

/** Play: one slider step every FRAME_MS, and only once the previous blend is on screen. */
const T_STEP = 0.05;
const FRAME_MS = 250;

const cache = new Map<number, Measured>();
function measuredAt(t: number): Measured {
  if (t === 0) return measuredStored("regcoil");
  if (t === 1) return measuredStored("desc");
  let m = cache.get(t);
  if (!m) {
    m = measure(blendedCoils(t));
    cache.set(t, m);
  }
  return m;
}

const pct = (v: number) => `${(100 * v).toFixed(1)}%`;

export function TradeoffStep({ nav }: { nav: StepNav }) {
  const [t, setT] = useState(0);
  // Plays only when the learner presses Play, from the first guess to the refined coilset.
  const [playing, setPlaying] = useState(false);
  const shown = useDeferredValue(t);
  const busy = shown !== t;

  useEffect(() => {
    if (!playing || busy) return;
    if (t >= 1) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setT((x) => Math.min(1, Math.round((x + T_STEP) * 100) / 100)), FRAME_MS);
    return () => clearTimeout(id);
  }, [playing, busy, t]);

  const play = () => {
    if (t >= 1) setT(0);
    setPlaying(true);
  };
  const m = useMemo(() => measuredAt(shown), [shown]);
  const surface = useMemo(() => errorSurface(displayField(blendedCoils(shown))), [shown]);
  const coils: ViewCoil[] = useMemo(() => m.coils.map((c) => ({ points: c.points, color: "#74b98a", radius: 0.008 })), [m]);
  const first = measuredStored("regcoil").values, refined = measuredStored("desc").values;
  const where = shown === 0 ? "the first guess" : shown === 1 ? "the refined coilset" : `${Math.round(shown * 100)}% of the way to refined`;

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={coils} heatPlane={null} surface={surface} height={400} />
        </div>
        <ColorLegend scale={ERROR_SCALE} displayFactor={100} label="B·n / |B| [%] on the boundary — blue: leaves, red: enters" />
        <div className="viz-controls">
          <button type="button" onClick={playing ? () => setPlaying(false) : play}>
            {playing ? "Pause" : "▶ Play"}
          </button>
          <Slider
            label={<>First guess → refined</>}
            value={t}
            min={0}
            max={1}
            step={T_STEP}
            onChange={(v) => {
              setPlaying(false);
              setT(v);
            }}
            display={`t = ${t.toFixed(2)}`}
          />
        </div>
        <p className="hint">
          Showing {where}.{busy && " Computing…"} A straight line between the two end points, to see which way the
          metrics move; the optimizer's real path, step by step, is in <StepLink to="c6-run">Step 6.2</StepLink>.
        </p>
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>A straight line, not the optimizer's path.</b> Each Fourier coefficient and current is (1 − t)·first guess +
              t·refined. The dataset does not record the path DESC took; <StepLink to="c6-run">Step 6.2</StepLink> shows a real
              re-run of it, one accepted state at a time.
            </li>
            <li>
              <b>Same numbers as CoilStellaration.</b> All four metrics are computed as in Steps 4.1–4.2 and Chapter 3; at
              t = 0 and t = 1 they equal the exported metrics (tested). The field error uses 64-point quadrature on each
              smooth coil (as DESC does), within 10⁻⁵ of the export.
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 4.3</p>
          <h2>The trade-off</h2>
          <p>
            To push B·n down, the coils must follow the boundary more closely. Press Play and watch what that costs, from the
            first guess ({pct(first.field_error)} field error) to the refined coilset ({pct(refined.field_error)}):
          </p>
          <ul className="bullets">
            <li>
              they <b>bend tighter</b>, to follow its twists (curvature {first.curvature.toFixed(2)} →{" "}
              {refined.curvature.toFixed(2)});
            </li>
            <li>
              they <b>move closer to the plasma</b>, where their field can be shaped more finely (coil to plasma{" "}
              {first.coil_to_plasma.toFixed(3)} → {refined.coil_to_plasma.toFixed(3)});
            </li>
            <li>
              they <b>crowd closer together</b> (coil to coil {first.coil_to_coil.toFixed(3)} →{" "}
              {refined.coil_to_coil.toFixed(3)}).
            </li>
          </ul>
          <p>Accuracy is bought with engineering margin. Lengths and curvature are normalized by the minor radius <Equation display={false} tex="a" />.</p>
        </header>

        <Section title="The four metrics, as the coils change">
          <MetricRadar first={first} current={m.values} currentLabel={shown === 1 ? "refined" : shown === 0 ? "first guess" : "this blend"} />
          <p className="hint">
            Follows the 3D view (Play or the slider). Each axis is the margin to the benchmark target, outward = better. At
            t = 1 the refined coilset sits exactly on the dashed target, because the targets are its own metrics.
          </p>
        </Section>

        <Section title="Where the constraints go">
          <p>Written as one optimization problem, designing the coils reads:</p>
          <Equation
            tex={String.raw`\begin{aligned}\min_{\text{coil coefficients, currents}}\quad & f = \text{field error } (\mathbf B\cdot\mathbf n \text{ on the boundary})\\ \text{s.t.}\quad & \text{max curvature} \le \kappa^* \\ & \text{coil–plasma distance} \ge d_{cp}^* \\ & \text{coil–coil distance} \ge d_{cc}^*\end{aligned}`}
          />
          <ul className="bullets">
            <li>
              The <b>loss</b> f is what gets pushed down: how much the field crosses the boundary (Chapter 3). The number of
              coils is chosen beforehand and stays fixed.
            </li>
            <li>
              The engineering limits are the <b>constraints</b> ("s.t.", subject to): they are not made as small as possible,
              they only have to hold.
            </li>
            <li>
              An optimizer can keep them as constraints, which the answer must satisfy, or move them <b>into the loss</b> as
              penalties that grow when a limit is broken, for example{" "}
              <Equation display={false} tex={String.raw`f + w\,\max(0,\ \kappa_{\max}-\kappa^*)^2`} />. A larger weight{" "}
              <Equation display={false} tex="w" /> respects the limit more strictly, at the cost of field error.
            </li>
          </ul>
          <p className="hint">
            The benchmark does not say how: it only checks the final coilset against all four targets. One real tool's
            choice, with its exact loss, limits and optimizer, is in <StepLink to="c6-problem">Step 6.1</StepLink>.
          </p>
        </Section>

        <Section title="What the benchmark asks">
          <p>
            <b>The score depends on these four targets only</b>, and on having the required number of coils: the largest
            field error and the largest curvature must stay below theirs, the coil-to-coil and coil-to-plasma distances above
            theirs. Nothing else counts, not even coil length.
          </p>
          <p>
            The targets are the refined coilset's own metrics: a prediction must reach all four at once, which is why the
            refined coilset lands exactly on the dashed polygon.
          </p>
          <details className="details">
            <summary>The targets, as CoilStellaration gives them</summary>
            <CodeBlock
              label="types.py RequirementMetrics; data_utils.py row_to_requirement_metrics"
              code={`RequirementMetrics(
${METRICS.map((x) => `    ${x.field}=${x.target.toPrecision(4)},  # ${x.bound === "min" ? "lower" : "upper"} bound`).join("\n")}
    n_coils_per_half_period=${GENERATION_REQUIREMENTS.n_coils_per_half_period},  # a different count scores 0
)`}
            />
          </details>
        </Section>

        <Remember>A prediction must reach all four targets together: the field error and the three engineering limits.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
