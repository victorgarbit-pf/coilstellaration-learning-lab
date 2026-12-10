/**
 * Step 3.1: a target field. A hidden coil makes a target field; one button runs a small optimizer
 * that moves a coil (starting from Step 2.1's circle) until its field matches. The loop of Step
 * 3.0, run on a small flat example. The coil is not edited by hand here.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Section } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { InverseLoop } from "../../components/InverseFlow";
import { createFieldFit, fieldMismatch } from "../../physics/fieldMatch";
import { Filament } from "../../physics/filament";
import { Vector3, vec3 } from "../../physics/vector3";
import { FieldThumbnail } from "../../visualization/FieldThumbnail";
import { LossPlot } from "../../visualization/LossPlot";
import {
  HIDDEN_CURRENT,
  HIDDEN_FIELD,
  HIDDEN_TARGET,
  MISMATCH_GOAL,
  pct,
} from "./hiddenCoil";
import { START_COIL } from "../biot-savart/sharedCoil";
import {
  COLOR_SCALE,
  DEFAULT_NUMERICS,
  MASK_DISTANCE,
  NumericalDetails,
  WireFieldView,
  useWireField,
} from "../biot-savart/WireFieldView";

/**
 * Pace of the animation: one optimizer iteration (17 field evaluations on a coarse grid) every
 * ITERATION_MS, the coil gliding from one iterate to the next in between, so each move can be
 * followed. A run takes about 15 iterations, about 6 s (2 iterations per frame, under half a
 * second, was too fast to watch: reviewer comment). Only the iterates are optimizer states; the
 * in-between shapes are drawn for the eye.
 */
const ITERATION_MS = 400;
const MAX_ITERATIONS = 500;

/** Starts from Step 2.1's circle: 8 nodes, 500 A. */
export function FindCoilStep({ nav }: { nav: StepNav }) {
  const [points, setPoints] = useState<Vector3[]>(START_COIL.points);
  const [numerics, setNumerics] = useState(DEFAULT_NUMERICS);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  /** The optimizer ran to its end: running it again would change nothing, so only Reset is offered. */
  const [found, setFound] = useState(false);
  const frame = useRef<number | null>(null);

  const current = HIDDEN_CURRENT; // the target's current, so only the shape has to be found
  const coil: Filament = useMemo(() => ({ points, closed: true }), [points]);
  const { field, options, computeMs } = useWireField(coil, current, numerics);
  const mismatch = useMemo(() => fieldMismatch(coil, current, HIDDEN_TARGET), [coil, current]);
  const done = mismatch < MISMATCH_GOAL;

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setRunning(false);
  }, []);
  useEffect(() => stop, [stop]); // cancel on unmount

  // Gradient descent on the coil's nodes, one iteration every ITERATION_MS; the drawn coil glides
  // between iterates.
  const run = () => {
    stop();
    const fit = createFieldFit(points, { current, target: HIDDEN_TARGET, box: 0.95 });
    setHistory([fit.step(0).loss]);
    setRunning(true);
    let from = points, to = points, last = performance.now() - ITERATION_MS, iterations = 0, finished = false;
    const tick = (now: number) => {
      const u = (now - last) / ITERATION_MS;
      if (u < 1) {
        const w = u * u * (3 - 2 * u);
        setPoints(from.map((p, i) => vec3(p.x + w * (to[i].x - p.x), p.y + w * (to[i].y - p.y), 0)));
        frame.current = requestAnimationFrame(tick);
        return;
      }
      setPoints(to);
      if (finished) {
        frame.current = null;
        setRunning(false);
        setFound(true);
        return;
      }
      last = now;
      const r = fit.step(1);
      from = to;
      to = r.points;
      setHistory((h) => [...h, ...r.losses]);
      finished = r.converged || r.loss < MISMATCH_GOAL / 4 || ++iterations >= MAX_ITERATIONS;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const reset = () => {
    stop();
    setHistory([]);
    setFound(false);
    setPoints(START_COIL.points);
  };

  const tex = (t: string) => <Equation display={false} tex={t} />;

  return (
    <div className="split">
      <WireFieldView
        below={
          <details className="panel-section details">
            <summary>Simplifications</summary>
            <ul className="bullets">
              <li>
                <b>Flat coil.</b> The coil and the field share the plane {tex("z=0")}. Real coils are 3D curves (Step 2.3).
              </li>
              <li>
                <b>Thin wire.</b> The maths treats the coil as a line; the {MASK_DISTANCE * 100} cm closest to it are not
                coloured. The mismatch ignores the 5 cm closest to the hidden coil, and fades out the 6 cm closest to
                yours.
              </li>
              <li>
                <b>Illustrative target.</b> The hidden coil is a bean shaped like a typical stellarator plasma
                cross-section (taller than wide, dented on the side facing the torus axis), not CoilStellaration data.
              </li>
              <li>
                <b>Animation.</b> The colours trail behind the coil for a moment; the real field follows almost instantly.
              </li>
            </ul>
          </details>
        }
        wire={coil}
        current={current}
        field={field}
        options={options}
        target={null}
        hint={<>Press “Find the coil” and watch the coil and its field change · hover to read B<sub>z</sub></>}
      />

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 3.1</p>
          <h2>A target field</h2>
          <p>
            A hidden coil makes the <b>target field</b> below. The coil on the right starts as the circle of Step 2.1. Press
            the button: an optimizer runs the loop of Step 3.0 and reshapes the coil until its field matches the target.
          </p>
        </header>

        <section className="panel-section challenge" aria-labelledby="target-title">
          <h3 id="target-title">The target</h3>
          <div className="target-row">
            <figure>
              <FieldThumbnail field={HIDDEN_FIELD} scale={COLOR_SCALE} maskDistance={MASK_DISTANCE} size={120} label="Target field made by the hidden coil" />
              <figcaption>Target field</figcaption>
            </figure>
            <div>
              <div className={`match${done ? " matched" : ""}`} aria-live="polite">
                <span>
                  mismatch = <strong>{pct(mismatch)}</strong>
                  {done ? " ✓ matched" : ` · goal: under ${pct(MISMATCH_GOAL)}`}
                </span>
              </div>
              <div className="button-row">
                {running ? (
                  <button type="button" onClick={stop}>Stop</button>
                ) : (
                  <button type="button" className="primary" onClick={run} disabled={found} title={found ? "The optimizer has finished: press Reset to start again" : undefined}>
                    Find the coil
                  </button>
                )}
                <button type="button" onClick={reset}>Reset</button>
              </div>
              {found && <p className="hint">The optimizer has finished. Press Reset to start again.</p>}
            </div>
          </div>
          {history.length > 1 && <LossPlot history={history} marks={[{ value: MISMATCH_GOAL, label: "goal" }]} format={pct} yLabel="mismatch" />}
          <InverseLoop current={`${current} A`} mismatch={pct(mismatch)} feedback="The optimizer adjusts the coil to lower the mismatch, step after step (gradient descent)." />
        </section>

        <Section title="It works here, not in 3D">
          <p>
            This optimizer works because the problem is small and flat: one coil in a plane, 16 numbers. It does not scale
            to the 3D coils of a stellarator, with hundreds of numbers and a field to match all over a surface. Chapters 5
            and 6 show the tools that do.
          </p>
        </Section>

        <Remember>An optimizer can solve a small inverse problem by running Biot–Savart in a loop; real stellarator coils need dedicated tools.</Remember>

        <NextStepButton {...nav} />

        <NumericalDetails numerics={numerics} onNumerics={setNumerics} wire={coil} field={field} computeMs={computeMs} />
      </aside>
    </div>
  );
}
