/**
 * Step 2.2: from nodes to Fourier coefficients. The learner's own coil from Step 2.1 (its nodes
 * can still be dragged here) and one button, "Smooth out": the 8 nodes become N = 3 Fourier
 * coefficients (DESC layout). The button stays disabled while the coil is still the starting
 * circle, whose series is trivial (one mode). Nothing Fourier is shown before the button is
 * pressed. Current, Biot–Savart and field are unchanged; only the description of the coil changes.
 */

import { useCallback, useMemo, useState } from "react";
import { CoefficientTable } from "../../components/CoefficientTable";
import { CoilSketch } from "../../components/CoilSketch";
import { Section } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { Filament } from "../../physics/filament";
import { vec3 } from "../../physics/vector3";
import { samplePlanarSeries } from "../../physics/fourierCurve";
import { fourierFromPolygon } from "../../physics/shapeMatch";
import { START_NODES, SharedCoil } from "./sharedCoil";
import { DEFAULT_NUMERICS, MASK_DISTANCE, WireFieldView, useWireField } from "./WireFieldView";

/** Modes kept: 3. */
const N = 3;
const SAMPLES = 128; // straight pieces fed to Biot–Savart for the smooth curve
/** A coil counts as reshaped once some node is this far from the starting circle [m]. */
const RESHAPED_DISTANCE = 0.03;

/** The explicit series for one coordinate, up to N = 3: c = "x" or "y". */
const seriesTex = (c: string) =>
  String.raw`\begin{aligned}${c}(s) = ${c}_0 &+ ${c}_{c1}\cos s + ${c}_{s1}\sin s \\ &+ ${c}_{c2}\cos 2s + ${c}_{s2}\sin 2s \\ &+ ${c}_{c3}\cos 3s + ${c}_{s3}\sin 3s\end{aligned}`;

function ProsCons() {
  return (
    <section className="panel-section pros-cons" aria-labelledby="pros-cons-title">
      <h3 id="pros-cons-title">Why Fourier, and not another description?</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">Description</th>
            <th scope="col">Pros</th>
            <th scope="col">Cons</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Nodes (2.1)</th>
            <td>Simple. Moving one node changes only the two straight pieces next to it.</td>
            <td>Corners, where curvature is infinite. A smooth shape needs many nodes.</td>
          </tr>
          <tr>
            <th scope="row">Splines</th>
            <td>Smooth. Each control point moves only part of the curve.</td>
            <td>Built from pieces; closing the loop smoothly needs a periodic variant.</td>
          </tr>
          <tr className="chosen">
            <th scope="row">Fourier (from now on)</th>
            <td>
              Closed and smooth by construction. Coarse to fine: low n is the overall shape, N is one knob for detail.
              Exact derivatives, so length and curvature (Chapter 4) come straight from the coefficients. A fixed-size
              vector. The format of DESC and CoilStellaration.
            </td>
            <td>Global: one coefficient moves the whole coil. Sharp features need many modes.</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

export function FourierCoilStep({ nav, shared, onShare }: { nav: StepNav; shared: SharedCoil; onShare: (c: SharedCoil) => void }) {
  const [converted, setConverted] = useState(false);
  const movePoint = useCallback(
    (i: number, x: number, y: number) => onShare({ ...shared, points: shared.points.map((p, k) => (k === i ? vec3(x, y, 0) : p)) }),
    [shared, onShare],
  );

  const nodes: Filament = useMemo(() => ({ points: shared.points, closed: true }), [shared.points]);
  const series = useMemo(() => fourierFromPolygon(shared.points, N), [shared.points]);
  const smooth: Filament = useMemo(() => ({ points: samplePlanarSeries(series.u, series.v, SAMPLES), closed: true }), [series]);
  const coil = converted ? smooth : nodes;
  const { field, options } = useWireField(coil, shared.current, DEFAULT_NUMERICS);
  const reshaped = shared.points.some((p, i) => !START_NODES[i] || Math.hypot(p.x - START_NODES[i].x, p.y - START_NODES[i].y) > RESHAPED_DISTANCE);
  const nNumbers = 2 * (2 * N + 1);

  return (
    <div className="split">
      <WireFieldView
        below={
          <>
            <ProsCons />
            <details className="panel-section details">
              <summary>Simplifications</summary>
              <ul className="bullets">
                <li>
                  <b>Conversion.</b> The nodes are walked at constant speed, starting at the first node, and the first {N}{" "}
                  modes of x(s) and y(s) are kept. Corners get rounded: {N} modes cannot follow a sharp corner.
                </li>
                <li>
                  <b>Sampled curve.</b> The smooth coil's field uses {SAMPLES} straight pieces; the error falls as
                  1/(pieces)². The {MASK_DISTANCE * 100} cm closest to the coil are not coloured.
                </li>
              </ul>
            </details>
          </>
        }
        wire={coil}
        current={shared.current}
        field={field}
        options={options}
        smoothCurve={converted}
        onPointMove={converted ? undefined : movePoint}
        hint={
          converted ? (
            <>Your coil, now a smooth curve from {nNumbers} Fourier coefficients</>
          ) : (
            <>Your coil from Step 2.1: {shared.points.length} nodes · drag a node to reshape it · hover to read B<sub>z</sub></>
          )
        }
      />

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 2.2</p>
          <h2>Smooth out your coil</h2>
          <p>
            Here is your coil from 2.1: {shared.points.length} nodes joined by straight lines, with corners. Press the
            button to describe it instead with a few <b>Fourier coefficients</b>: a smooth, closed curve. Current, law and
            field work exactly as before; only how the coil is written down changes.
          </p>
          <div className="button-row">
            {converted ? (
              <button type="button" onClick={() => setConverted(false)}>Back to the nodes</button>
            ) : (
              <button type="button" className="primary" disabled={!reshaped} onClick={() => setConverted(true)}>
                Smooth out (Fourier, N = {N})
              </button>
            )}
          </div>
          {!reshaped && !converted && (
            <p className="hint">
              <b>First give your coil a shape of your own:</b> drag a white node on the plot to dent or stretch it. A circle
              needs only one Fourier mode, so most of its coefficients would be zero.
            </p>
          )}
        </header>

        <section className="panel-section" aria-labelledby="two-title">
          <h3 id="two-title">Your coil</h3>
          <div className="two-descriptions">
            <figure className={converted ? "" : "current"}>
              <CoilSketch points={shared.points} nodes label="Your coil drawn through its nodes" />
              <figcaption>
                <b>Nodes</b> (Step 2.1)
                <br />
                {shared.points.length} points × (x, y) = <b>{2 * shared.points.length} numbers</b>
              </figcaption>
            </figure>
            {converted ? (
              <figure className="current">
                <CoilSketch points={smooth.points} label="Your coil drawn from Fourier coefficients" />
                <figcaption>
                  <b>Fourier</b> (from now on)
                  <br />
                  N = {N}: 2 × (2N + 1) = <b>{nNumbers} numbers</b>
                  <br />
                  <span className="muted">smooth and closed by construction</span>
                </figcaption>
              </figure>
            ) : (
              <figure className="placeholder">
                <figcaption className="muted">Press “Smooth out” to see the Fourier version.</figcaption>
              </figure>
            )}
          </div>
        </section>

        {converted && (
          <Section title="The Fourier description">
            <Equation tex={seriesTex("x")} />
            <Equation tex={seriesTex("y")} />
            <ul className="bullets">
              <li>
                <Equation display={false} tex="s" /> runs once around the coil, from 0 to <Equation display={false} tex={String.raw`2\pi`} />.
                Every term repeats after one turn, so the curve always closes.
              </li>
              <li>
                Seven numbers per coordinate: a constant (the centre) and a cos and a sin weight for each of 1, 2 and 3
                turns.
              </li>
            </ul>
            <details className="coeff-details">
              <summary>Show your {nNumbers} coefficients</summary>
              <CoefficientTable
                columns={[
                  { label: "x", values: series.u },
                  { label: "y", values: series.v },
                ]}
              />
              <p className="hint">
                Each number multiplies the term in its row; the rows are in the order DESC and CoilStellaration store them.
                They depend on where your first node sits: starting the walk elsewhere shifts s, which mixes cos and sin
                terms without changing the curve.
              </p>
            </details>
          </Section>
        )}

        <Remember>A few Fourier coefficients describe a coil that is always smooth and closed.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
