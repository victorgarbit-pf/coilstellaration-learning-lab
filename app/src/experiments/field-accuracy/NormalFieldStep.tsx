/**
 * Step 3.3: the signed normal field B·n/|B| on the whole boundary, for the example's first-guess
 * coilset (REGCOIL) and its refinement (DESC), labelled by role since Chapters 5–6 come later; in 3D, next to CoilStellaration's own metric.
 * Below, an illustrative cross-section (SchematicSectionView) shows what B·n measures, with arrows
 * on a wall, and how the field error falls as the coils improve.
 */

import { useMemo, useState } from "react";
import { Section, Segmented } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { OperatorFlow } from "../../components/OperatorFlow";
import { ColorLegend } from "../../visualization/ColorLegend";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { SchematicSectionView } from "./SchematicSectionView";
import {
  COILSETS,
  CoilsetKey,
  ERROR_SCALE,
  FIELD_SAMPLES,
  N_PHI,
  N_THETA,
  PROVENANCE,
  drawCoils,
  errorSurface,
  exportedError,
  pct,
  storedField,
} from "./accuracyData";

const KEYS: CoilsetKey[] = ["regcoil", "desc"];
const COIL_VIEWS: Record<CoilsetKey, ViewCoil[]> = {
  regcoil: drawCoils(COILSETS.regcoil.data).map((c) => ({ points: c.points, color: "#74b98a", radius: 0.008 })),
  desc: drawCoils(COILSETS.desc.data).map((c) => ({ points: c.points, color: "#74b98a", radius: 0.008 })),
};

export function NormalFieldStep({ nav }: { nav: StepNav }) {
  const [key, setKey] = useState<CoilsetKey>("regcoil");
  const [showCoils, setShowCoils] = useState(true);
  const field = useMemo(() => storedField(key), [key]);
  const surface = useMemo(() => errorSurface(field), [field]);
  const theirs = useMemo(() => Object.fromEntries(KEYS.map((k) => [k, exportedError(k)])) as Record<CoilsetKey, { max: number; mean: number }>, []);
  const tex = (t: string) => <Equation display={false} tex={t} />;

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={showCoils ? COIL_VIEWS[key] : []} heatPlane={null} surface={surface} height={500} />
          <div className="plot-overlay viewport-overlay">
            <Segmented
              label="Coilset"
              value={key}
              options={KEYS.map((k) => ({ value: k, label: COILSETS[k].label }))}
              onChange={setKey}
            />
            <button type="button" onClick={() => setShowCoils((s) => !s)}>
              {showCoils ? "Hide coils" : "Show coils"}
            </button>
          </div>
        </div>
        <ColorLegend
          scale={ERROR_SCALE}
          displayFactor={100}
          label="B·n / |B| [%] — blue: the field leaves the surface, red: it enters"
        />
        <SchematicSectionView />
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>Real coilsets.</b> First guess <code>{COILSETS.regcoil.id}</code> ({COILSETS.regcoil.source}) and refined{" "}
              <code>{COILSETS.desc.id}</code> ({COILSETS.desc.source}),
              with their metrics, from <code>{PROVENANCE.dataset}</code> (one row of the results table).
            </li>
            <li>
              <b>Two grids.</b> The colours use {N_THETA} × {N_PHI} points per field period and {FIELD_SAMPLES} pieces per coil.
              The table shows CoilStellaration's exported numbers, on its own grid (81 × 161 over half a turn of θ, by
              symmetry). On that grid this app's values match the exported ones to within 3×10⁻⁴ at every point (tested).
            </li>
            <li>
              <b>Coils only.</b> No plasma current, as in CoilStellaration's metric.
            </li>
            <li>
              <b>The cross-section figure is illustrative.</b> Its boundary is the real one (half a field period round, at φ = 60°), but
              its arrows are made up to show what B·n means: all the same length, drawn in the plane of the section (the
              real field mostly goes round the torus, through that plane), tilted through the boundary at random (15°–45°,
              a very poor coilset), and turned back by the same angle at every iteration, so they keep moving to the end. No
              coils are computed, and a real optimizer does not pace itself like this. The plot's two lines are the real
              coilsets' largest errors.
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 3.3</p>
          <h2>Which coilset is better?</h2>
          <p>
            The example comes with two coilsets made for the same boundary: a quick <b>first guess</b>, and a <b>refined</b>{" "}
            version, the first guess improved by an optimizer (Chapters 5 and 6 show how).
          </p>
          <p>
            The better coilset has the smaller B·n: its field crosses the boundary less, so it reproduces more closely the
            field it was asked to make. The colours on the right show where each coilset's field goes through the surface;
            white means it runs along it.
          </p>
          <OperatorFlow
            inputs={[
              { kind: "coil", title: "Coilset", detail: `${COILSETS[key].label}: Fourier coefficients of 6 stored coils [m]` },
              { kind: "current", title: "Currents", detail: "one per stored coil [A]" },
            ]}
            operator="Biot–Savart"
            operatorDetail="then B·n on the boundary"
            output={{ kind: "field", title: "Normal field", detail: "B·n/|B| at every point of the boundary", value: `max ${pct(theirs[key].max)}` }}
          />
        </header>

        <Section title="The field error">
          <Equation tex={String.raw`\varepsilon(\theta,\varphi)=\frac{|\mathbf B\cdot\mathbf n|}{|\mathbf B|}`} />
          <p className="hint">
            CoilStellaration calls it <code>normalized_field_error</code>: B·n divided by the field strength, so it does not
            depend on how strong the field is overall. It is computed at every point of the boundary; CoilStellaration's
            accuracy metric is its largest value over the whole boundary (the "max" column).
          </p>
          <table className="metric-table">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">max</th>
                <th scope="col">mean</th>
              </tr>
            </thead>
            <tbody>
              {KEYS.map((k) => (
                <tr key={k} className={k === key ? "current" : ""}>
                  <th scope="row">{COILSETS[k].label}</th>
                  <td>{pct(theirs[k].max)}</td>
                  <td>{pct(theirs[k].mean)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">Means are plain averages over the grid points (not weighted by area).</p>
        </Section>

        <Section title="What it means">
          <ul className="bullets">
            <li>
              The <b>first guess</b> gets the coils roughly right: up to about {pct(theirs.regcoil.max)} of the field crosses
              the boundary, in bands that follow the coils.
            </li>
            <li>
              The <b>refined</b> coilset, the same coils moved by an optimizer to lower B·n, is about{" "}
              {(theirs.regcoil.max / theirs.desc.max).toFixed(0)}× better: {pct(theirs.desc.max)} at most.
            </li>
            <li>
              A large {tex("B_n")} means the magnetic field crosses the target boundary: the coils make a different plasma shape from
              the one that was designed.
            </li>
          </ul>
        </Section>

        <Remember>The field error is |B·n|/|B| on the boundary; CoilStellaration's accuracy metric is its largest value over the whole boundary.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
