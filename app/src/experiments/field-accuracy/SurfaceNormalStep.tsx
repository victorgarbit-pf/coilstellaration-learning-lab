/**
 * Step 3.2: the plasma boundary and its normal. The real boundary of the curated example, its
 * outward normals, and at one chosen point the refined coilset's field split into its part along the
 * surface and its part through it (B·n).
 */

import { useMemo, useState } from "react";
import { Section, Slider } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { biotSavartSum } from "../../physics/biotSavart";
import { asFilaments, expandCoilset } from "../../physics/coilset";
import { surfacePoint } from "../../physics/surface";
import { scale as scaleVec, vec3 } from "../../physics/vector3";
import { CoilViewport3D, ViewArrow, ViewCoil } from "../../visualization/CoilViewport3D";
import { BOUNDARY, COILSETS, FIELD_SAMPLES, IDS, NFP, PLAIN_SURFACE, PROVENANCE, drawCoils } from "./accuracyData";

const DESC = COILSETS.desc;
const DESC_FILAMENTS = asFilaments(expandCoilset(DESC.data, FIELD_SAMPLES));
const VIEW_COILS: ViewCoil[] = drawCoils(DESC.data).map((c) => ({ points: c.points, color: "#a9d3b5", radius: 0.007 }));
/** Arrow length per tesla for the field arrow [m/T]. */
const B_ARROW = 0.2;
const NORMAL_LENGTH = 0.15; // m
const rad = (d: number) => (d * Math.PI) / 180;

/** A sparse set of outward normals all over the boundary. */
const NORMALS: ViewArrow[] = (() => {
  const out: ViewArrow[] = [];
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 8; j++) {
      const p = surfacePoint(BOUNDARY, (2 * Math.PI * j) / 8, (2 * Math.PI * i) / 30);
      out.push({ origin: p.position, vector: scaleVec(p.normal, 0.05), color: "#9aa0a6" });
    }
  }
  return out;
})();

export function SurfaceNormalStep({ nav }: { nav: StepNav }) {
  const [thetaDeg, setThetaDeg] = useState(0);
  const [phiDeg, setPhiDeg] = useState(290); // the side facing the initial camera

  const at = useMemo(() => {
    const p = surfacePoint(BOUNDARY, rad(thetaDeg), rad(phiDeg));
    const B = biotSavartSum(DESC_FILAMENTS, [p.position])[0];
    const bmag = Math.hypot(B.x, B.y, B.z);
    const bn = B.x * p.normal.x + B.y * p.normal.y + B.z * p.normal.z;
    return { p, B, bmag, bn };
  }, [thetaDeg, phiDeg]);

  const arrows: ViewArrow[] = useMemo(
    () => [
      ...NORMALS,
      { origin: at.p.position, vector: scaleVec(at.p.normal, NORMAL_LENGTH), color: "#202124" },
      { origin: at.p.position, vector: vec3(at.B.x * B_ARROW, at.B.y * B_ARROW, at.B.z * B_ARROW), color: "#2166ac" },
    ],
    [at],
  );

  const tex = (t: string) => <Equation display={false} tex={t} />;
  const mT = (v: number) => `${(v * 1e3).toFixed(1)} mT`;

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={VIEW_COILS} heatPlane={null} surface={PLAIN_SURFACE} arrows={arrows} height={520} />
          <div className="plot-overlay viewport-overlay" aria-live="polite">
            <dl className="point-readout">
              <dt>|B|</dt>
              <dd>{at.bmag.toFixed(3)} T</dd>
              <dt>B·n</dt>
              <dd>{mT(at.bn)}</dd>
              <dt>|B·n| / |B|</dt>
              <dd>{(100 * Math.abs(at.bn) / at.bmag).toFixed(2)}%</dd>
            </dl>
          </div>
          <p className="viewport-legend legend-line">
            <span className="swatch-arrow normal" /> outward normal n at the chosen point (grey: elsewhere)
            <br />
            <span className="swatch-arrow field" /> magnetic field B of the coils there ({B_ARROW * 100} cm per tesla)
          </p>
        </div>
        <div className="viz-controls">
          <Slider label={<>Point: θ (round the cross-section)</>} value={thetaDeg} min={0} max={359} step={1} onChange={setThetaDeg} display={`${thetaDeg}°`} />
          <Slider label={<>φ (around the torus)</>} value={phiDeg} min={0} max={359} step={1} onChange={setPhiDeg} display={`${phiDeg}°`} />
        </div>
        <p className="hint">Drag to rotate · scroll to zoom · θ = 0 is the outboard side, farthest from the axis</p>
        <details className="panel-section details">
          <summary>Simplifications and data</summary>
          <ul className="bullets">
            <li>
              <b>Real boundary.</b> The ConStellaration boundary <code>{IDS.constellaration_boundary_id}</code> from{" "}
              <code>{PROVENANCE.boundary_dataset}</code>, the target of the curated example ({NFP} field periods).
            </li>
            <li>
              <b>Coils only.</b> The field is that of the example's refined coilset <code>{DESC.id}</code> (made by DESC,
              Chapter 6); no plasma current is included,
              as in CoilStellaration's metric.
            </li>
            <li>
              <b>Sampled coils.</b> {FIELD_SAMPLES} straight pieces per coil. On CoilStellaration's own grid this app's
              |B·n|/|B| matches the exported metric to within 3×10⁻⁴ at every point (tested).
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 3.2</p>
          <h2>The plasma boundary and its normal</h2>
          <p>
            A stellarator is designed around a <b>target plasma boundary</b>: the surface the plasma should fill. In
            CoilStellaration it is an input, given as Fourier coefficients like a coil, but for a surface. The grey shape
            is the boundary of the curated example.
          </p>
          <p>
            At every point the surface has a <b>normal</b>: the unit vector {tex(String.raw`\mathbf n`)} perpendicular to it,
            pointing out.
          </p>
        </header>

        <Section title="B·n: one number for the match">
          <Equation tex={String.raw`B_n=\mathbf B\cdot\mathbf n`} />
          <ul className="bullets">
            <li>
              {tex(String.raw`\mathbf B`)} is the field the coils make; {tex(String.raw`\mathbf n`)} is the normal of the{" "}
              <b>target</b> boundary.
            </li>
            <li>
              The target field runs along its own boundary: for it, {tex("B_n = 0")} everywhere.
            </li>
            <li>
              So {tex("B_n")} of the coils' field measures how well they make the target boundary, and hence the target
              field (Step 3.0). Ideally {tex("B_n = 0")} everywhere.
            </li>
            <li>Move the point: the blue field arrow lies almost flat on the surface.</li>
          </ul>
        </Section>

        <Remember>B·n, the coils' field through the target boundary, measures how well they make the target field: ideally 0 everywhere.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
