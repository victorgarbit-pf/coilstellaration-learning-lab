/**
 * Step 3.3's "what B·n measures" figure: one real cross-section of the target boundary, with an
 * ILLUSTRATIVE field drawn as equal arrows sitting on it (physics/schematicSection.ts), tilted at
 * random through the boundary. "Improve the coils" (only on the learner's click) turns them step by
 * step until they lie along the boundary, and the largest field error is plotted as it falls.
 * No field lines, no colours: just a boundary and arrows.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { sectionFromBoundary, sectionPoint, wallArrow } from "../../physics/schematicSection";
import { LossPlot } from "../../visualization/LossPlot";
import { SectionArrow, SectionPlot } from "../../visualization/SectionPlot";
import { BOUNDARY, COILSETS, exportedError } from "./accuracyData";

/** The plane half a field period round, φ = π/NFP (the grey plane of Step 2.3). */
const SECTION = sectionFromBoundary(BOUNDARY, true);
const N_WALL = 240;
const WALL: [number, number][] = Array.from({ length: N_WALL }, (_, k) => sectionPoint(SECTION, (2 * Math.PI * k) / N_WALL));
const N_ARROWS = 14;
/** Drawn arrow length [m] (all the same: only the direction matters here). */
const ARROW_LENGTH = 0.08;
/** Largest field error after the last iteration (illustrative). */
const END_ERROR = 0.0034;
const ITERATIONS = 14;
const ITERATION_MS = 350;
const FIELD_BLUE = "#2166ac";
const EXTENT = { rMin: 0.54, rMax: 1.29, zMin: -0.18, zMax: 0.18 };
/** The real coilsets' largest field error (CoilStellaration's exported metric), as reference lines. */
const MARKS = (["regcoil", "desc"] as const).map((k) => ({ value: exportedError(k).max, label: `${COILSETS[k].label.toLowerCase()} (real)` }));

/** A small seeded random generator (mulberry32), so the starting arrows are the same on every visit. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Starting arrows (illustrative: a very poor coilset): evenly spread round the section with a little
 * jitter, each tilted through the boundary by 15°–45°, in or out at random.
 */
const START = (() => {
  const rand = seeded(7);
  return Array.from({ length: N_ARROWS }, (_, i) => ({
    theta: (2 * Math.PI * (i + 0.5 + 0.5 * (rand() - 0.5))) / N_ARROWS,
    tilt: (rand() < 0.5 ? -1 : 1) * ((15 + 30 * rand()) * Math.PI) / 180,
  }));
})();
const MAX_TILT = Math.max(...START.map((a) => Math.abs(a.tilt)));

const pct = (v: number) => `${(100 * v).toFixed(v < 0.01 ? 2 : 1)}%`;
/**
 * The arrows turn by the same angle at every iteration (illustrative pacing, so they keep moving
 * visibly to the end): each arrow's tilt is w times its starting tilt, with w falling linearly from
 * 1 to W_END. The error shown is exactly what the arrows show (sin of their tilt), so on the log
 * plot it falls slowly at first, then faster.
 */
const W_END = Math.asin(END_ERROR) / MAX_TILT;
const weightAt = (k: number) => 1 - ((1 - W_END) * k) / ITERATIONS;
/** Largest field error over the arrows at tilt weight w. */
const largestAt = (w: number) => Math.sin(w * MAX_TILT);

export function SchematicSectionView() {
  /** Iterations done, fractional while the arrows turn towards the next iterate. */
  const [k, setK] = useState(0);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<number[]>(() => [largestAt(1)]);
  const frame = useRef<number | null>(null);
  const finished = k >= ITERATIONS;

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);

  const run = () => {
    stop();
    setRunning(true);
    const start = performance.now();
    let recorded = 0;
    const tick = (now: number) => {
      const t = Math.min(ITERATIONS, (now - start) / ITERATION_MS);
      const done = Math.floor(t);
      if (done > recorded) {
        const added = Array.from({ length: done - recorded }, (_, i) => largestAt(weightAt(recorded + i + 1)));
        recorded = done;
        setHistory((h) => [...h, ...added]);
      }
      setK(t);
      if (t < ITERATIONS) frame.current = requestAnimationFrame(tick);
      else {
        frame.current = null;
        setRunning(false);
      }
    };
    frame.current = requestAnimationFrame(tick);
  };

  const reset = () => {
    stop();
    setK(0);
    setHistory([largestAt(1)]);
  };

  const w = weightAt(k);
  const arrows: SectionArrow[] = useMemo(() => {
    const h = ARROW_LENGTH / 2;
    return START.map(({ theta, tilt }): SectionArrow => {
      const a = wallArrow(SECTION, theta, Math.sin(w * tilt));
      const [R, Z] = a.base;
      // Centred on the boundary, so it visibly cuts through it when tilted.
      return { from: [R - h * a.dir[0], Z - h * a.dir[1]], to: [R + h * a.dir[0], Z + h * a.dir[1]], color: FIELD_BLUE, width: 2, head: true, halo: true };
    });
  }, [w]);

  return (
    <section className="panel-section schematic-section" aria-labelledby="schematic-title">
      <h3 id="schematic-title">What B·n measures</h3>
      <p className="muted schematic-tag">Illustrative field, not computed from coils · real cross-section of the target boundary</p>
      <div className="schematic-row">
        <SectionPlot
          series={[]}
          outlines={[{ points: WALL, className: "target-outline-poly" }]}
          arrows={arrows}
          extent={EXTENT}
          label="Cross-section of the target boundary, with arrows showing the direction of an illustrative field"
        />
        <div>
          <div className="button-row">
            <button type="button" className="primary" onClick={run} disabled={running || finished}>
              ▶ Improve the coils
            </button>
            <button type="button" onClick={reset} disabled={running || k === 0}>
              Reset
            </button>
          </div>
          <p className="readout" aria-live="polite">
            <span>
              largest field error here = <strong>{pct(largestAt(w))}</strong>
            </span>
            <span className="muted">
              iteration {Math.floor(k)} of {ITERATIONS}
            </span>
          </p>
          <LossPlot history={history} marks={MARKS} format={pct} yLabel="field error" />
        </div>
      </div>
      <ul className="bullets hint">
        <li>
          Each <b>blue arrow</b> is the direction of the field at a point of the dashed boundary (all drawn the same
          length). B·n is its part <b>through</b> the boundary; divided by the field's strength, it is the field error.
        </li>
        <li>
          <b>Poor coils:</b> the arrows cut across the boundary, in or out: the field error is large.
        </li>
        <li>
          <b>Improving the coils</b> turns the arrows until they lie along the boundary: the field error falls (plot).
        </li>
      </ul>
    </section>
  );
}
