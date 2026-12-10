/**
 * Step 4.2: distances. A sketch of the two distances first, then the closest coil-to-plasma
 * (purple) and coil-to-coil (orange) pairs of a real coilset, drawn as segments (red when below
 * the target).
 */

import { useDeferredValue, useMemo, useState } from "react";
import { Section, Segmented } from "../../components/Controls";
import { DistanceSketch } from "./Schematics";
import { CodeBlock } from "../../components/CodeBlock";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { ClosestPair } from "../../physics/constraints";
import { rotateZ } from "../../physics/coilset";
import { CoilViewport3D, ViewCoil, ViewMarker } from "../../visualization/CoilViewport3D";
import { PLAIN_SURFACE } from "../field-accuracy/accuracyData";
import { MetricTable } from "./MetricTable";
import { BOUNDARY, COILSETS, CoilsetKey, METRIC, MINOR_RADIUS, Measured, NFP, measuredStored } from "./constraintData";

const KEYS: CoilsetKey[] = ["regcoil", "desc"];
type Kind = "coil_to_coil" | "coil_to_plasma";
const a = MINOR_RADIUS;
/** Mean major radius of the boundary (its constant Fourier term). */
const R0 = BOUNDARY.r_cos[0][(BOUNDARY.r_cos[0].length - 1) / 2];
const cm = (m: number) => `${(100 * m).toFixed(1)} cm`;
/** Segment colours per distance (palette exception, AGENTS.md); red when below the target. */
const KIND_COLOR: Record<Kind, string> = { coil_to_plasma: "#6a3d9a", coil_to_coil: "#e08214" };

export function DistanceStep({ nav }: { nav: StepNav }) {
  const [key, setKey] = useState<CoilsetKey>("desc");
  const [kind, setKind] = useState<Kind>("coil_to_plasma");
  const [zoom, setZoom] = useState(false);
  const shownKey = useDeferredValue(key);
  const busy = shownKey !== key;

  const m: Measured = useMemo(() => measuredStored(shownKey), [shownKey]);
  const pairs: ClosestPair[] = kind === "coil_to_coil" ? m.coilToCoil : m.coilToPlasma;
  const target = METRIC[kind].target * a;
  const worst = pairs.reduce((w, p, i) => (p.distance < pairs[w].distance ? i : w), 0);

  const { coils, markers } = useMemo(() => {
    const out: ViewCoil[] = m.coils.map((c) => ({ points: c.points, color: "#8cc79e", radius: 0.006 }));
    const mk: ViewMarker[] = [];
    // The pairs of one field period, copied to every period (rotations about z).
    for (let k = 0; k < NFP; k++) {
      const rot = (p: { x: number; y: number; z: number }) => rotateZ(p, (2 * Math.PI * k) / NFP);
      pairs.forEach((p, i) => {
        const bad = p.distance < target * (1 - 1e-3);
        const color = bad ? "#c62828" : KIND_COLOR[kind];
        out.push({ points: [rot(p.from), rot(p.to)], color, radius: i === worst ? 0.008 : 0.005, closed: false });
        mk.push({ position: rot(p.from), color, radius: 0.013 }, { position: rot(p.to), color, radius: 0.013 });
      });
    }
    return { coils: out, markers: mk };
  }, [m, pairs, target, worst, kind]);

  const w = pairs[worst];
  // Look across the smallest segment, from the side away from the plasma's centre line, so it is not hidden.
  const focus = useMemo(() => {
    if (!zoom) return null;
    const mid = { x: (w.from.x + w.to.x) / 2, y: (w.from.y + w.to.y) / 2, z: (w.from.z + w.to.z) / 2 };
    const u = { x: w.from.x - w.to.x, y: w.from.y - w.to.y, z: w.from.z - w.to.z };
    const r = Math.hypot(mid.x, mid.y);
    // Away from the magnetic axis (roughly the circle of radius R0 = the boundary's mean major radius).
    const out = { x: (mid.x / r) * (r - R0), y: (mid.y / r) * (r - R0), z: mid.z };
    const side = kind === "coil_to_plasma" ? u : out;
    const n = Math.hypot(side.x, side.y, side.z) || 1;
    const perp = { x: -u.y, y: u.x, z: 0 }, pn = Math.hypot(perp.x, perp.y) || 1;
    return { target: mid, distance: 0.75, direction: { x: side.x / n + (0.8 * perp.x) / pn, y: side.y / n + (0.8 * perp.y) / pn, z: side.z / n + 0.3 } };
  }, [zoom, w, kind]);
  const tex = (t: string) => <Equation display={false} tex={t} />;
  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={coils} heatPlane={null} surface={kind === "coil_to_plasma" ? PLAIN_SURFACE : null} markers={markers} focus={focus} height={460} />
          <div className="plot-overlay viewport-overlay">
            <Segmented
              label="Measure"
              value={kind}
              options={[
                { value: "coil_to_plasma", label: "Coil to plasma" },
                { value: "coil_to_coil", label: "Coil to coil" },
              ]}
              onChange={setKind}
            />
            <Segmented label="Coilset" value={key} options={KEYS.map((x) => ({ value: x, label: COILSETS[x].label }))} onChange={setKey} />
            <button type="button" onClick={() => setZoom((z) => !z)}>
              {zoom ? "Whole coilset" : "Zoom to the closest pair"}
            </button>
          </div>
        </div>
        <p className="hint">
          Segments ({kind === "coil_to_plasma" ? "purple: coil to plasma" : "orange: coil to coil"}): the closest pair for
          each coil (each field period repeats the same pairs); the thick one is the smallest, {cm(pairs[worst].distance)},
          normalized {(pairs[worst].distance / a).toFixed(3)}. Red: below the target.
          {busy && " Computing…"}
        </p>
        <MetricTable values={m.values} />
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>Same numbers as CoilStellaration.</b> Point-to-point distances between 401 points per coil and, for the
              plasma, the boundary at 161 × 161 points per field period (DESC's grids). Every coil's value matches the
              exported <code>coil_to_coil_min_distances</code> and <code>coil_to_plasma_min_distances</code> for both
              coilsets (tested).
            </li>
            <li>
              <b>Fast and exact.</b> Like CoilStellaration (<code>min_distance_utils.py</code>), the search groups points
              into small patches and skips pairs of patches that cannot hold the minimum; the result equals the
              brute-force one (tested).
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 4.2</p>
          <h2>Distances: room around the coils</h2>
        </header>

        <Section title="The idea">
          <DistanceSketch />
          <ul className="bullets">
            <li>
              <b className="dist-plasma">Coil to plasma:</b> the smallest gap between any coil and the plasma boundary. A
              reactor needs room there for the vessel wall, the blanket and the shielding that protects the superconductor.
            </li>
            <li>
              <b className="dist-coil">Coil to coil:</b> the smallest gap between two coils. A real coil is a thick winding
              in a steel case: neighbours must not touch, and need room for supports and access.
            </li>
          </ul>
          <p>
            The two pull opposite ways. Moving coils away from the plasma crowds them together, since there is less room on
            the inside of the torus; moving them apart brings them closer to the plasma.
          </p>
        </Section>

        <Section title="The benchmark metrics">
          <p>
            Both distances are normalized by the plasma's minor radius {tex("a")} = {cm(a)}. Targets here: coil to plasma ≥{" "}
            {METRIC.coil_to_plasma.target.toFixed(3)} ({cm(METRIC.coil_to_plasma.target * a)}), coil to coil ≥{" "}
            {METRIC.coil_to_coil.target.toFixed(3)} ({cm(METRIC.coil_to_coil.target * a)}).
          </p>
        </Section>

        <details className="panel-section details">
          <summary>The same idea in maths</summary>
          <Equation tex={String.raw`d_{cp}=\min_{\text{coil points},\ \text{boundary points}}|\mathbf r_{\text{coil}}-\mathbf r_{\text{plasma}}|`} />
          <Equation tex={String.raw`d_{cc}=\min_{\text{coil }i\neq j}\ \min_{s,t}|\mathbf r_i(s)-\mathbf r_j(t)|`} />
          <p className="hint">The benchmark uses {tex(String.raw`d_{cp}/a`)} and {tex(String.raw`d_{cc}/a`)}.</p>
          <CodeBlock
            label="How CoilStellaration reduces them (data_utils.py)"
            code={`a = metrics.minor_radius
min_normalized_coil_to_coil_distance = float(
    np.min(metrics.coil_to_coil_min_distances / a))
min_normalized_coil_to_plasma_distance = float(
    np.min(metrics.coil_to_plasma_min_distances / a))`}
          />
        </details>

        <Remember>Coils must keep away from the plasma and from each other, and these two distances pull opposite ways.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
