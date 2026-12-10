/**
 * Step 4.1: curvature. One stored coil of a real coilset coloured by |κ|·a, the osculating
 * circle at a chosen point, and the signed curvature along the coil against the benchmark
 * target. Values from physics/constraints.ts (tested against CoilStellaration's export).
 */

import { useMemo, useState } from "react";
import { Section, Segmented, Slider } from "../../components/Controls";
import { CurvatureSketch } from "./Schematics";
import { CodeBlock } from "../../components/CodeBlock";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { COIL_EVAL_POINTS, curvatureAt } from "../../physics/constraints";
import { add, scale as scaleVec } from "../../physics/vector3";
import { CoilViewport3D, ViewCoil, ViewMarker } from "../../visualization/CoilViewport3D";
import { ProfilePlot } from "../../visualization/ProfilePlot";
import { COILSETS, CoilsetKey, METRIC, MINOR_RADIUS, curvatureColor, storedCurvatures } from "./constraintData";

const KEYS: CoilsetKey[] = ["regcoil", "desc"];
const TARGET = METRIC.curvature.target;
const a = MINOR_RADIUS;

/** Where |κ| is largest over all stored coils of a coilset. */
function tightest(key: CoilsetKey): { coil: number; k: number } {
  let best = -1, coil = 0, k = 0;
  storedCurvatures(key).curvatures.forEach((row, i) =>
    row.forEach((v, j) => {
      if (Math.abs(v) > best) {
        best = Math.abs(v);
        coil = i;
        k = j;
      }
    }),
  );
  return { coil, k };
}

export function CurvatureStep({ nav }: { nav: StepNav }) {
  const [key, setKey] = useState<CoilsetKey>("desc");
  const [coil, setCoil] = useState(() => tightest("desc").coil);
  const [k, setK] = useState(() => tightest("desc").k);
  const m = storedCurvatures(key);
  const cs = COILSETS[key].data;
  const kappaA = useMemo(() => m.curvatures[coil].map((v) => v * a), [m, coil]);

  const s = (2 * Math.PI * k) / COIL_EVAL_POINTS;
  const at = useMemo(() => curvatureAt({ x: cs.coil_x_n[coil], y: cs.coil_y_n[coil], z: cs.coil_z_n[coil] }, s), [cs, coil, s]);
  const rho = 1 / Math.abs(at.kappa);

  const coils: ViewCoil[] = useMemo(() => {
    const colors = kappaA.map((v) => curvatureColor(v, TARGET));
    return m.coils.map((c) =>
      c.unique === coil && c.period === 0 && !c.mirrored
        ? { points: c.points, color: "#0f4d22", radius: 0.012, colors }
        : { points: c.points, color: "#e3e6ea", radius: 0.004 },
    );
  }, [m, coil, kappaA]);

  // Osculating circle: centre = point + ρ·n, in the plane of tangent and normal.
  // Points c + ρ(−n cos t + T sin t): t = 0 is the coil point itself. Not drawn for an almost straight piece.
  const { circle, markers } = useMemo(() => {
    const mk: ViewMarker[] = [{ position: at.position, color: "#202124", radius: 0.016 }];
    if (rho > 2) return { circle: [] as ViewCoil[], markers: mk };
    const centre = add(at.position, scaleVec(at.normal, rho));
    const pts = Array.from({ length: 96 }, (_, i) => {
      const t = (2 * Math.PI * i) / 96;
      return add(centre, add(scaleVec(at.normal, -rho * Math.cos(t)), scaleVec(at.tangent, rho * Math.sin(t))));
    });
    mk.push({ position: centre, color: "#202124", radius: 0.007 });
    return { circle: [{ points: pts, color: "#202124", radius: 0.0025 }], markers: mk };
  }, [at, rho]);

  const maxAll = (k: CoilsetKey) => Math.max(...storedCurvatures(k).curvatures.flat().map(Math.abs)) * a;
  // Look at the selected coil from outside the torus.
  const focus = useMemo(() => {
    const pts = m.coils.find((c) => c.unique === coil && c.period === 0 && !c.mirrored)!.points;
    const n = pts.length;
    return { target: { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n, z: pts.reduce((s, p) => s + p.z, 0) / n }, distance: 2.4 };
  }, [m, coil]);
  const jump = () => {
    const t = tightest(key);
    setCoil(t.coil);
    setK(t.k);
  };
  const tex = (t: string) => <Equation display={false} tex={t} />;
  const over = Math.abs(at.kappa) * a > TARGET * 1.001;

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={[...coils, ...circle]} heatPlane={null} markers={markers} focus={focus} height={460} />
          <div className="plot-overlay viewport-overlay">
            <Segmented label="Coilset" value={key} options={KEYS.map((x) => ({ value: x, label: COILSETS[x].label }))} onChange={setKey} />
            <Segmented
              label="Coil"
              value={String(coil)}
              options={cs.coil_x_n.map((_, i) => ({ value: String(i), label: String(i + 1) }))}
              onChange={(v) => setCoil(Number(v))}
            />
          </div>
        </div>
        <div className="viz-controls cut-controls">
          <Slider label={<>Point along the coil</>} value={k} min={0} max={COIL_EVAL_POINTS - 1} step={1} onChange={setK} display={`s = ${((360 * k) / COIL_EVAL_POINTS).toFixed(0)}°`} />
          <button type="button" onClick={jump}>Tightest bend</button>
        </div>
        <ProfilePlot values={kappaA} limit={TARGET} limitLabel={`target ±${TARGET.toFixed(2)}`} cursor={k} onPick={setK} yLabel="normalized curvature" />
        <div className="readout">
          <dl className="point-readout">
            <dt>curvature κ</dt>
            <dd>
              {at.kappa.toFixed(2)} m⁻¹ ({at.kappa >= 0 ? "convex: bends toward the coil's centre" : "concave: bends away from it"})
            </dd>
            <dt>bend radius 1/|κ|</dt>
            <dd>{rho < 10 ? `${(100 * rho).toFixed(1)} cm` : "almost straight"}</dd>
            <dt>normalized curvature</dt>
            <dd className={over ? "bad" : ""}>
              {(Math.abs(at.kappa) * a).toFixed(3)} (target ≤ {TARGET.toFixed(3)})
            </dd>
          </dl>
        </div>
        <p className="legend-line">
          <span className="swatch-coil" style={{ borderColor: "#8cc79e" }} /> straight ·{" "}
          <span className="swatch-coil" style={{ borderColor: "#0b3d1a" }} /> at the target ·{" "}
          <span className="swatch-coil" style={{ borderColor: "#c62828" }} /> above it · black ring: the osculating circle
        </p>
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>Real coilsets.</b> The example's first-guess and refined coilsets (Chapter 3). Only the 6 stored coils are
              measured: the other 30 are mirror images and rotated copies, with the same curvatures.
            </li>
            <li>
              <b>Same numbers as CoilStellaration.</b> Curvature from the exact derivatives of the Fourier series at
              CoilStellaration's 401 points per coil, signed as DESC does. It matches the exported{" "}
              <code>coil_curvatures</code> at all 6 × 401 points of both coilsets (tested).
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 4.1</p>
          <h2>Curvature: how sharply a coil bends</h2>
          <p>
            Chapter 3 judged coils by their field. A coilset tuned only for B·n = 0 would end up with coils that hug the
            plasma, bend sharply and crowd each other: they would make the field, but nobody could build them. So
            CoilStellaration scores three geometric quantities next to the field error. This chapter takes them one at a
            time, on the same two real coilsets.
          </p>
        </header>

        <Section title="The idea">
          <CurvatureSketch />
          <p>
            Curvature says how sharply a coil bends. At each point, fit the circle that best follows the bend: a gentle bend
            fits a large circle, a sharp bend a small one. Curvature is one over that circle's radius.
          </p>
          <p>
            Coils are wound from superconducting cable, which cannot bend too sharply without damage. So the benchmark caps
            the curvature: no bend may fit a circle smaller than a set size.
          </p>
        </Section>

        <Section title="The benchmark metric">
          <p>
            The largest curvature over all coils, normalized by the plasma's minor radius {tex("a")} ={" "}
            {(100 * a).toFixed(1)} cm so that it does not depend on the machine's size. Here the target {TARGET.toFixed(2)}{" "}
            means no bend tighter than a circle of radius {((100 * a) / TARGET).toFixed(1)} cm.
          </p>
          <table className="metric-table">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">max curvature (normalized)</th>
                <th scope="col">tightest bend radius</th>
              </tr>
            </thead>
            <tbody>
              {KEYS.map((x) => (
                <tr key={x} className={x === key ? "current" : ""}>
                  <th scope="row">{COILSETS[x].label}</th>
                  <td>{maxAll(x).toFixed(3)}</td>
                  <td>{((100 * a) / maxAll(x)).toFixed(1)} cm</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Benchmark target</th>
                <td>≤ {TARGET.toFixed(3)}</td>
                <td>≥ {((100 * a) / TARGET).toFixed(1)} cm</td>
              </tr>
            </tbody>
          </table>
          <p className="hint">
            The refined coilset bends about {(maxAll("desc") / maxAll("regcoil")).toFixed(1)}× more sharply than the first
            guess: part of the price of its lower field error (Step 4.3). Its tightest bend sits exactly on the target, for a
            reason explained in 4.3.
          </p>
        </Section>

        <details className="panel-section details">
          <summary>The same idea in maths</summary>
          <Equation tex={String.raw`\kappa(s)=\frac{|\mathbf r'(s)\times\mathbf r''(s)|}{|\mathbf r'(s)|^{3}}=\frac{1}{\rho(s)}`} />
          <p className="hint">
            {tex(String.raw`\rho`)} is the radius of the best-fitting circle, the <i>osculating circle</i> (black ring in the
            3D view). The derivatives come straight from the Fourier coefficients. DESC gives {tex(String.raw`\kappa`)} a sign: +
            where the coil bends toward its own centre, − where it bends away. The benchmark uses the size, |κ|.
          </p>
          <Equation tex={String.raw`\texttt{max\_normalized\_coil\_curvature}=a\cdot\max_{\text{coils},\,s}|\kappa|`} />
          <CodeBlock
            label="How CoilStellaration reduces it (data_utils.py, metrics_to_requirement_metrics)"
            code={`max_normalized_coil_curvature = float(
    np.max(np.abs(metrics.normalized_coil_curvatures))
)  # normalized_coil_curvatures = coil_curvatures * minor_radius`}
          />
        </details>

        <Remember>Curvature measures how sharply a coil bends, and lower field error usually costs sharper bends.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
