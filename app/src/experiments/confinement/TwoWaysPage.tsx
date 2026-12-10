/**
 * Chapter 1, a single page: two ways to confine a fusion plasma. The coils of each machine are
 * swept round the torus one by one, then a design/operation table.
 *
 * The tokamak is illustrative (`sweptCoilset`: identical flat rings) and says so. The stellarator
 * is real: the 30 refined coils of the "Start here" example (welcomeData.ts).
 */

import { useEffect, useMemo, useState } from "react";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { expandCoilset, sweptCoilset } from "../../physics/coilset";
import { Vector3, vec3 } from "../../physics/vector3";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { prefersReducedMotion } from "../../visualization/motion";
import { welcomeCoils } from "../welcome/welcomeData";

const R0 = 1.0; // the stellarator example's major radius [m]
const SAMPLES = 96;
const STEP_MS = 140;
const GREEN = "#1a7334";
const YELLOW = "#ffcc00";

/** Coils in sweep order: sorted by the toroidal angle of their centre. */
function sweepOrder(points: Vector3[][]): Vector3[][] {
  const angle = (ps: Vector3[]) => {
    let x = 0, y = 0;
    for (const p of ps) {
      x += p.x;
      y += p.y;
    }
    return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
  };
  return [...points].sort((a, b) => angle(a) - angle(b));
}

/** Tokamak: 18 identical flat circles (radius 0.4 m, about the size of the stellarator's coils), standing upright round the torus. */
const TOKAMAK = sweepOrder(
  expandCoilset(
    sweptCoilset({ u: [0, 0, 0, 0, 0.4, 0, 0], v: [0, 0, 0.4, 0, 0, 0, 0] }, { R0, scale: 1, nfp: 3, nUnique: 3, current: 1 }),
    SAMPLES,
  ).map((c) => c.points),
);
/** Stellarator: the 30 real coils of the "Start here" example: 5 twisted 3D shapes, repeated by the symmetries. */
const STELLARATOR = sweepOrder(welcomeCoils(SAMPLES).map((c) => c.points));
/** The tokamak's plasma current, drawn as one ring on the torus' centre circle. */
const PLASMA_RING: Vector3[] = Array.from({ length: 128 }, (_, k) => {
  const t = (2 * Math.PI * k) / 128;
  return vec3(R0 * Math.cos(t), R0 * Math.sin(t), 0);
});

/** Plays the sweep once on arrival (all coils at once under reduced motion); `replay` restarts it. */
function useSweep(total: number) {
  const [count, setCount] = useState(() => (prefersReducedMotion() ? total : 1));
  useEffect(() => {
    if (count >= total) return;
    const id = window.setTimeout(() => setCount(count + 1), STEP_MS * (18 / total));
    return () => window.clearTimeout(id);
  }, [count, total]);
  return { count, done: count >= total, replay: () => setCount(1) };
}

function Machine({ title, coils, extra, caption, sweep }: {
  title: string;
  coils: Vector3[][];
  extra?: ViewCoil[];
  caption: string;
  sweep: ReturnType<typeof useSweep>;
}) {
  const shown: ViewCoil[] = useMemo(
    () => [
      ...coils.slice(0, sweep.count).map((points) => ({ points, color: GREEN, radius: 0.01 })),
      ...(sweep.done ? (extra ?? []) : []),
    ],
    [coils, sweep.count, sweep.done, extra],
  );
  return (
    <figure className="machine">
      <h3>{title}</h3>
      <CoilViewport3D coils={shown} heatPlane={null} height={300} />
      <figcaption className="hint" aria-live="polite">
        {sweep.done ? caption : `Coil ${sweep.count} of ${coils.length}…`}
      </figcaption>
    </figure>
  );
}

export function TwoWaysPage({ nav }: { nav: StepNav }) {
  const tok = useSweep(TOKAMAK.length);
  const stell = useSweep(STELLARATOR.length);
  const ring: ViewCoil[] = useMemo(() => [{ points: PLASMA_RING, color: YELLOW, radius: 0.02 }], []);
  const replay = () => {
    tok.replay();
    stell.replay();
  };

  return (
    <div className="split">
      <div className="viz">
        <div className="machines">
          <Machine title="Tokamak" coils={TOKAMAK} extra={ring} caption="Flat, identical coils, plus a large current in the plasma (yellow)." sweep={tok} />
          <Machine title="Stellarator" coils={STELLARATOR} caption="Twisted 3D coils: the coils alone do the work." sweep={stell} />
        </div>
        <div className="viz-controls">
          <button type="button" onClick={replay}>
            ▶ Replay the sweep
          </button>
        </div>
        <p className="hint">
          The tokamak is a simplified illustration. The stellarator's coils are real, from the CoilStellaration dataset (the
          example of "Start here"). Drag to rotate, scroll to zoom.
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Chapter 1</p>
          <h2>Two ways to confine a fusion plasma</h2>
          <p>
            A fusion plasma is far too hot to touch any wall, so it is held by a magnetic field, inside a donut-shaped vessel (a
            torus). Coils around the donut make this field. To hold the plasma, the field must also <b>twist</b> as it goes
            round.
          </p>
          <ul className="bullets">
            <li>
              A <b>tokamak</b> uses simple flat coils and gets the twist from a large electric current driven through the
              plasma itself.
            </li>
            <li>
              A <b>stellarator</b> gets the twist from the shape of its coils alone: no plasma current is needed.
            </li>
          </ul>
        </header>

        <table className="metric-table pros-cons">
          <thead>
            <tr>
              <th scope="col" />
              <th scope="col">Design</th>
              <th scope="col">Operation</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Tokamak</th>
              <td className="pro">
                Simple, flat coils
              </td>
              <td className="con">
                Needs a large plasma current, which runs in pulses and can collapse suddenly (a disruption)
              </td>
            </tr>
            <tr>
              <th scope="row">Stellarator</th>
              <td className="con">
                Twisted 3D coils, found by optimization
              </td>
              <td className="pro">
                No plasma current to drive, so it can run continuously
              </td>
            </tr>
          </tbody>
        </table>

        <p>
          Designing stellarator coils is the hard part, and it is what this course is about. CoilStellaration asks a machine
          learning model to do it.
        </p>

        <Remember>A stellarator is hard to design but easier to operate; a tokamak is the opposite.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
