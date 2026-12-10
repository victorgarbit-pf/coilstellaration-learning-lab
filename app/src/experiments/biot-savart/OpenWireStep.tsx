/**
 * Step 2.1: from a wire to a coil. What the Biot–Savart operator is, first on one open wire, then
 * on the closed coil the learner makes from it (this step absorbed the former Step 2.2).
 *
 * It starts from a straight wire with a small current. The user raises the current and drags the
 * handles. The wire and the electrons follow the controls at once; the drawn field lags behind and
 * eases toward the exact Biot–Savart field of the new wire.
 *
 * "Close the wire into a coil" then animates the wire: straightened, bent into a circle at
 * constant length (`bentWire`), and grown to the starting circle of 8 nodes (`START_NODES`). Every
 * frame's field is the exact field of the wire drawn. Closing is required before moving on: the
 * closed coil is then reshaped freely (no target here; the inverse problem is Chapter 3) and
 * shared with 2.2 (Fourier description).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Section } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { OperatorFlow } from "../../components/OperatorFlow";
import { Remember } from "../../components/Remember";
import { Filament, bentWire } from "../../physics/filament";
import { Vector3, vec3 } from "../../physics/vector3";
import { prefersReducedMotion } from "../../visualization/motion";
import { START_COIL, START_NODES, SharedCoil } from "./sharedCoil";
import { TiltedView } from "./TiltedView";
import { DEFAULT_NUMERICS, MASK_DISTANCE, NumericalDetails, useWireField } from "./WireFieldView";

/** A straight wire along the x axis, with four handles to bend it. */
const DEFAULT_POINTS: Vector3[] = [vec3(-0.75, 0, 0), vec3(-0.25, 0, 0), vec3(0.25, 0, 0), vec3(0.75, 0, 0)];
const DEFAULT_CURRENT = 100; // A: start with a small current, so a weak field is already there
/** The electrons drift twice as fast on the open wire as in the later steps, to draw the eye to the current. */
const ELECTRON_SPEED_FACTOR = 2;
const WIRE_LENGTH = 1.5; // m, the straight wire's length
const BEND_SEGMENTS = START_NODES.length;
/** Radius of the starting circle [m]. */
const COIL_RADIUS = Math.hypot(START_NODES[0].x, START_NODES[0].y);
/** Animation phases [s]: straighten (only if bent), bend into a circle, grow to the starting circle. */
const T_STRAIGHTEN = 0.5, T_BEND = 1.6, T_GROW = 0.8;

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const lerpPoints = (a: Vector3[], b: Vector3[], u: number) =>
  a.map((p, i) => vec3(p.x + u * (b[i].x - p.x), p.y + u * (b[i].y - p.y), 0));

/**
 * The wire at time `t` [s] of the closing animation, starting from handles `from`. When done it is
 * exactly `START_NODES`: the grown ring has the same 8 points, numbered from another one.
 */
function closingShape(from: Vector3[], t: number): { points: Vector3[]; closed: boolean; done: boolean } {
  const straight = from.every((p, i) => p.x === DEFAULT_POINTS[i].x && p.y === DEFAULT_POINTS[i].y);
  const t0 = straight ? 0 : T_STRAIGHTEN;
  if (t < t0) return { points: lerpPoints(from, DEFAULT_POINTS, smooth(t / t0)), closed: false, done: false };
  const tb = t - t0;
  if (tb < T_BEND) return { points: bentWire(WIRE_LENGTH, BEND_SEGMENTS, smooth(tb / T_BEND)), closed: false, done: false };
  if (tb >= T_BEND + T_GROW) return { points: START_NODES, closed: true, done: true };
  const g = smooth((tb - T_BEND) / T_GROW);
  const r1 = WIRE_LENGTH / (2 * Math.PI);
  const k = 1 + g * (COIL_RADIUS / r1 - 1);
  const ring = bentWire(WIRE_LENGTH, BEND_SEGMENTS, 1).slice(0, BEND_SEGMENTS).map((p) => vec3(k * p.x, k * p.y, 0));
  return { points: ring, closed: true, done: false };
}

type Mode = "wire" | "closing" | "closed";

/**
 * `shared` is the closed coil where the learner left it (null while the wire is open); every change
 * of the closed coil is reported with `onShare`, and opening the wire again reports null.
 */
export function OpenWireStep({ nav, shared, onShare }: { nav: StepNav; shared: SharedCoil | null; onShare: (c: SharedCoil | null) => void }) {
  const [points, setPoints] = useState<Vector3[]>(DEFAULT_POINTS);
  const [currentMag, setCurrentMag] = useState(shared ? Math.abs(shared.current) : DEFAULT_CURRENT);
  const [direction, setDirection] = useState<1 | -1>(shared && shared.current < 0 ? -1 : 1);
  const current = direction * currentMag;
  const [mode, setMode] = useState<Mode>(shared ? "closed" : "wire");
  /** The animated wire while closing, and the closed coil afterwards. */
  const [shape, setShape] = useState<{ points: Vector3[]; closed: boolean } | null>(shared ? { points: shared.points, closed: true } : null);
  const [numerics, setNumerics] = useState(DEFAULT_NUMERICS);
  const frame = useRef<number | null>(null);
  const closed = mode === "closed";

  const stopAnimation = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);
  useEffect(() => stopAnimation, [stopAnimation]);

  // Report the closed coil so Step 2.2 can use it.
  useEffect(() => {
    if (closed && shape) onShare({ points: shape.points, current });
  }, [closed, shape, current, onShare]);

  const closeWire = () => {
    stopAnimation();
    const from = points;
    if (prefersReducedMotion()) {
      setShape(closingShape(from, 1e3));
      setMode("closed");
      return;
    }
    setMode("closing");
    const start = performance.now();
    const tick = (now: number) => {
      const s = closingShape(from, (now - start) / 1000);
      setShape({ points: s.points, closed: s.closed });
      if (s.done) {
        frame.current = null;
        setMode("closed");
      } else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const wire: Filament = useMemo(() => shape ?? { points, closed: false }, [shape, points]);
  // Exact field; the view lets the drawn colours trail it for a moment.
  const { field, options, computeMs } = useWireField(wire, current, numerics);

  const movePoint = useCallback(
    (i: number, x: number, y: number) => {
      const move = (ps: Vector3[]) => ps.map((p, k) => (k === i ? vec3(x, y, 0) : p));
      if (closed) setShape((s) => (s ? { ...s, points: move(s.points) } : s));
      else setPoints(move);
    },
    [closed],
  );
  /** Back to the straight wire. */
  const openAgain = () => {
    stopAnimation();
    setMode("wire");
    setShape(null);
    setPoints(DEFAULT_POINTS);
    setCurrentMag(DEFAULT_CURRENT);
    setDirection(1);
    setNumerics(DEFAULT_NUMERICS);
    onShare(null);
  };
  /** The in-plot Reset: the starting wire, or the starting circle once closed. */
  const reset = () => {
    if (!closed) return openAgain();
    setShape({ points: START_COIL.points, closed: true });
    setCurrentMag(Math.abs(START_COIL.current));
    setDirection(1);
    setNumerics(DEFAULT_NUMERICS);
  };

  const tex = (t: string) => <Equation display={false} tex={t} />;
  const reverse = () => setDirection((d) => (d === 1 ? -1 : 1));

  return (
    <div className="split">
      <TiltedView
        below={
          <details className="panel-section details">
            <summary>Simplifications</summary>
            <ul className="bullets">
              <li>
                <b>Open wire.</b> A steady current needs a closed circuit. The open wire is one piece of a circuit; the
                return path is left out. Closing it into a coil fixes that.
              </li>
              <li>
                <b>Flat coil.</b> The coil lies in the plane {tex("z=0")}, in {START_NODES.length} nodes joined by straight
                lines. Real coils are smooth 3D curves (Steps 2.2 and 2.3).
              </li>
              <li>
                <b>Thin wire.</b> The maths treats the wire as a line with no thickness; it is drawn thick to be visible.
                The field grows without bound next to a line, so the {MASK_DISTANCE * 100} cm closest to it are not
                coloured.
              </li>
              <li>
                <b>Arrows.</b> One sits on each point of a grid, along a short piece of the true field line through it.
                Its size grows with the field on a log scale, like the colours, not in proportion to it.
              </li>
              <li>
                <b>Animation.</b> The colours trail behind the wire for a moment so you can watch the field change. In
                reality the field follows almost instantly. Once the colours settle, they are the exact field of the wire
                shown; the probe readout is always exact.
              </li>
            </ul>
          </details>
        }
        coil={wire}
        current={current}
        field={field}
        options={options}
        currentMag={currentMag}
        onCurrentMag={setCurrentMag}
        onReverse={reverse}
        onReset={reset}
        editable={mode !== "closing"}
        onPointMove={movePoint}
        electronSpeedFactor={closed ? 1 : ELECTRON_SPEED_FACTOR}
        hint={
          currentMag === 0 ? (
            <>No current, no field. Raise the current with the slider.</>
          ) : closed ? (
            <>Drag the white nodes to reshape the coil · drag elsewhere to rotate · point at the plane to read B<sub>z</sub></>
          ) : (
            <>Drag the white handles to bend the wire · drag elsewhere to rotate · point at the plane to read B<sub>z</sub></>
          )
        }
      />

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 2.1</p>
          <h2>{closed ? "A closed coil" : "What is Biot–Savart?"}</h2>
          {closed ? (
            <>
              <p>
                The ends have met: the current now goes round and comes back. That is a <b>coil</b>. Inside the loop, every
                piece of wire pushes the field the same way, so it adds up. Outside, it points the other way and fades with
                distance.
              </p>
              <p>
                The coil is made of {START_NODES.length} nodes. Same law, same inputs, same output as for the open wire.
              </p>
            </>
          ) : (
            <p>
              An electric current flowing through a wire creates a magnetic field around it. The <b>Biot–Savart law</b> says
              exactly which field: give it the <b>shape of the wire</b> and the <b>current</b> through it, and it returns the
              magnetic field everywhere in space.
            </p>
          )}
          <OperatorFlow
            inputs={[
              closed
                ? { kind: "coil", title: "Coil geometry", detail: `${START_NODES.length} nodes, closed [m]`, changed: true }
                : { kind: "coil", title: "Coil geometry", detail: "where the coil is [m]" },
              { kind: "current", title: "Current I", detail: "amperes [A]", value: `${current} A` },
            ]}
            operator="Biot–Savart"
            operatorDetail="fixed law"
            output={{
              kind: "field",
              title: "Magnetic field B",
              detail: "everywhere in space [T]",
              value: currentMag === 0 ? "zero everywhere" : "the view on the right",
            }}
          />
        </header>

        <Section title="Try it">
          {closed ? (
            <ol className="bullets steps">
              <li>Drag a node outward: the coil grows and the field inside spreads and weakens.</li>
              <li>Pull the nodes close together: a small coil makes a strong field in a small region.</li>
              <li>Dent one side: the field follows the shape of the coil.</li>
              <li>Press Reverse: the whole field flips sign.</li>
              <li>Raise the current: the arrows grow and the colours deepen.</li>
            </ol>
          ) : (
            <ol className="bullets steps">
              <li>The wire starts straight with a small current: a weak field curls round it.</li>
              <li>Raise the current: the electrons speed up and the field grows, strongest next to the wire.</li>
              <li>Drag a handle to bend the wire and watch the field follow.</li>
              <li>Press Reverse: the electrons turn around and the field flips sign.</li>
              <li>The arrows curl round the wire: up through the plane on one side (blue), down on the other (red).</li>
              <li>
                <b>Then close the wire into a coil</b> and watch the field inside the loop add up.
              </li>
            </ol>
          )}
          <div className="button-row">
            <button type="button" className={closed ? "" : "primary"} disabled={mode === "closing"} onClick={closed ? openAgain : closeWire}>
              {closed ? "Open it again" : "Close the wire into a coil"}
            </button>
          </div>
        </Section>

        {closed && (
          <Section title="What the colours and the arrows show">
            <p>
              The colours show only one part of the field: the part that goes straight through the plane, B<sub>z</sub>. The
              arrows show the whole field, pointing along it: up through the plane inside the coil (blue arrows), and back
              down outside it (red arrows), curling round the wire in between.
            </p>
            <p>
              The arrows are bigger where the field is stronger: near the wire, and everywhere when you raise the current.
              Both the colours and the arrows use a log scale, so a field ten times stronger looks one step stronger, not
              ten times.
            </p>
          </Section>
        )}

        <Section title="The law">
          <Equation
            tex={
              closed
                ? String.raw`\mathbf B(\mathbf x)=\frac{\mu_0 I}{4\pi}\oint_C \frac{d\boldsymbol\ell\times(\mathbf x-\mathbf r)}{|\mathbf x-\mathbf r|^3}`
                : String.raw`\mathbf B(\mathbf x)=\frac{\mu_0 I}{4\pi}\int_C \frac{d\boldsymbol\ell\times(\mathbf x-\mathbf r)}{|\mathbf x-\mathbf r|^3}`
            }
          />
          <ul className="bullets">
            <li>{tex("C")} is the wire, {tex("I")} the current: the two inputs.</li>
            <li>Each small piece {tex(String.raw`d\boldsymbol\ell`)} of wire adds a contribution that falls off as the inverse square of the distance; the field is their sum.</li>
            {closed && <li>The circle on the integral means {tex("C")} is closed: the coil ends where it starts.</li>}
          </ul>
        </Section>

        <Remember>Biot–Savart turns the shape of a wire and its current into the magnetic field; close the wire into a coil and, inside it, the fields of all its pieces add up.</Remember>

        <NextStepButton {...nav} blockedReason={closed ? undefined : "Close the wire into a coil first."} />

        {closed && <NumericalDetails numerics={numerics} onNumerics={setNumerics} wire={wire} field={field} computeMs={computeMs} />}
      </aside>
    </div>
  );
}
