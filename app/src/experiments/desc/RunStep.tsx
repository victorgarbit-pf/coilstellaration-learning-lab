/**
 * Step 6.2: the run, one recorded optimizer state at a time (no interpolation). The coils and
 * B·n on the boundary at each state, with DESC's objective parts and CoilStellaration's metrics
 * against the step.
 */

import { useEffect, useMemo, useState } from "react";
import { Section, Slider } from "../../components/Controls";
import { StepLink } from "../../components/StepLink";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { NormalField } from "../../physics/surface";
import { ColorLegend } from "../../visualization/ColorLegend";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { displayField } from "../constraints/constraintData";
import { ERROR_SCALE, drawCoils, errorSurface } from "../field-accuracy/accuracyData";
import { BOUNDS, DATASET, STEPS, coilsetAt } from "./descData";
import { StepPlot } from "./StepPlot";

const STEP_NUMBERS = STEPS.map((s) => s.step);
const LAST = STEPS.length - 1;
const fieldCache = new Map<number, NormalField>();
function fieldAt(k: number): NormalField {
  let f = fieldCache.get(k);
  if (!f) {
    f = displayField(coilsetAt(k));
    fieldCache.set(k, f);
  }
  return f;
}
const col = <K extends keyof (typeof STEPS)[0]["metrics"]>(key: K) => STEPS.map((s) => s.metrics[key] as number);
const pct = (v: number) => `${(100 * v).toFixed(v < 0.1 ? 1 : 0)}%`;

export function RunStep({ nav }: { nav: StepNav }) {
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setK((v) => (v >= LAST ? (setPlaying(false), v) : v + 1)), 450);
    return () => window.clearInterval(id);
  }, [playing]);
  const cs = useMemo(() => coilsetAt(k), [k]);
  const surface = useMemo(() => errorSurface(fieldAt(k)), [k]);
  const coils: ViewCoil[] = useMemo(() => drawCoils(cs).map((c) => ({ points: c.points, color: "#1a7334", radius: 0.008 })), [cs]);
  const s = STEPS[k];

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={coils} heatPlane={null} surface={surface} height={460} />
        </div>
        <ColorLegend scale={ERROR_SCALE} displayFactor={100} label="B·n / |B| [%] on the boundary — blue: leaves, red: enters" />
        <p className="hint">Drag to rotate. The controls and the curves are on the left: scrub through the run and watch the coils and their field error change here.</p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 6.2</p>
          <h2>Watching the optimizer work</h2>
          <p>
            A real run of CoilStellaration's refinement for this example, re-run with DESC and stopped after 40 iterations.
            Every state shown is one the optimizer actually reached; the metrics are CoilStellaration's, and this page's own
            computation agrees with them at every step (tested).
          </p>
        </header>

        <section className="panel-section run-curves">
          <div className="viz-controls step-controls">
            <button type="button" onClick={() => (k >= LAST ? (setK(0), setPlaying(true)) : setPlaying(!playing))}>
              {playing ? "Pause" : k >= LAST ? "Replay" : "Play"}
            </button>
            <Slider label="Recorded state" value={k} min={0} max={LAST} step={1} onChange={(v) => (setPlaying(false), setK(v))} display={`step ${s.step}`} />
          </div>
          <div className="readout">
            <span>largest field error: {pct(s.metrics.max_normalized_field_error)}</span>
            <span>total coil length: {s.metrics.total_coil_length_m.toFixed(2)} m</span>
            <span>objective: {s.objective.total.toFixed(4)}</span>
          </div>
          <StepPlot
            steps={STEP_NUMBERS}
            current={k}
            log
            yLabel="objective terms"
            format={(v) => v.toExponential(0)}
            series={[
              { values: STEPS.map((x) => x.objective.quadratic_flux_term), className: "series-field", label: "quadratic flux term" },
              { values: STEPS.map((x) => x.objective.length_term), className: "series-length", label: "length term" },
            ]}
          />
          <StepPlot
            steps={STEP_NUMBERS}
            current={k}
            yLabel="largest field error |B·n|/|B|"
            format={(v) => `${(100 * v).toFixed(0)}%`}
            series={[{ values: col("max_normalized_field_error"), className: "series-field", label: "this run" }]}
            limits={[{ y: DATASET.max_normalized_field_error, label: `the dataset's refined coilset: ${pct(DATASET.max_normalized_field_error)}`, className: "reference-line" }]}
          />
          <StepPlot
            steps={STEP_NUMBERS}
            current={k}
            yLabel="distances (normalized)"
            format={(v) => v.toFixed(2)}
            series={[
              { values: col("min_normalized_coil_to_coil_distance"), className: "series-coil", label: "coil–coil" },
              { values: col("min_normalized_coil_to_plasma_distance"), className: "series-coil2", label: "coil–plasma" },
            ]}
            limits={[
              { y: BOUNDS.coilCoil, label: "coil–coil bound", className: "limit-line" },
              { y: BOUNDS.coilPlasma, label: "coil–plasma bound", className: "limit-line" },
            ]}
          />
          <StepPlot
            steps={STEP_NUMBERS}
            current={k}
            yLabel="largest curvature (normalized)"
            format={(v) => v.toFixed(1)}
            series={[{ values: col("max_normalized_coil_curvature"), className: "series-coil", label: "curvature" }]}
            limits={[{ y: BOUNDS.curvature, label: "curvature limit", className: "limit-line" }]}
          />
          <p className="hint">
            Each dot is a state the optimizer accepted; the light line only guides the eye. Step 20 was dropped when the 41
            recorded states were thinned to 40.
          </p>
        </section>

        <Section title="What to watch">
          <ul className="bullets">
            <li>
              <b>The objective falls fivefold in the first 10 steps</b> (tenfold by step 40), all of it in the quadratic flux. The length term
              grows: the coils get longer ({STEPS[0].metrics.total_coil_length_m.toFixed(1)} →{" "}
              {STEPS[LAST].metrics.total_coil_length_m.toFixed(1)} m) and more bent, to shape the field.
            </li>
            <li>
              <b>The largest field error first rises</b> (steps 1–4) while the objective falls. The objective adds B·n² over
              the whole boundary; the benchmark looks at the single worst point. Lowering the total can briefly worsen the
              maximum.
            </li>
            <li>
              <b>The limits tighten.</b> Distances fall toward their bounds and the curvature climbs to its limit, then a little
              past it: the augmented Lagrangian lets a constraint be broken and pushes back gradually. At step 40 the curvature
              is still {(100 * (STEPS[LAST].metrics.max_normalized_coil_curvature / BOUNDS.curvature - 1)).toFixed(1)}% over.
            </li>
          </ul>
        </Section>

        <Section title="Chapter 4, seen from inside">
          <p>
            This is the trade-off of <StepLink to="c4-tradeoff">Step 4.3</StepLink> happening, along the optimizer's real path
            rather than 4.3's straight line: field accuracy is bought with longer, more sharply bent coils that sit
            closer to the plasma and to each other.
          </p>
        </Section>

        <Remember>The optimizer cuts B·n quickly at first, paying with length and curvature.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
