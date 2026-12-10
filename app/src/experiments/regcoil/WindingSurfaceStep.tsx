/**
 * Step 5.1: what REGCOIL does, as a pseudo-algorithm, next to what it solves for: a continuous
 * sheet of current on its winding surface (a surface a fixed distance outside the plasma
 * boundary: offset by regcoil_winding_surface_plasma_distance × minor radius), shown as the
 * single-valued current potential Φ_sv of the chosen solve, red–blue. No coils here: cutting the
 * sheet into coils is Step 5.2. Every number comes from CoilStellaration's run
 * (regcoil_….json; docs/architecture.md).
 */

import { useMemo, useState } from "react";
import { Section, Slider } from "../../components/Controls";
import { CodeBlock } from "../../components/CodeBlock";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { surfacePoint } from "../../physics/surface";
import { CoilViewport3D } from "../../visualization/CoilViewport3D";
import { SectionPlot } from "../../visualization/SectionPlot";
import { BOUNDARY, PLAIN_SURFACE } from "../field-accuracy/accuracyData";
import { PotentialLegend } from "./PotentialMap";
import { CHOSEN, LS, MINOR_RADIUS, NFP, N_STORED, RC, SEPARATION, TARGET_K, solve, windingOutline, windingSurfaceView } from "./regcoilData";

/** One fixed frame for every φ of the slider: the winding surface's extent over a field period (the boundary and the coils lie inside or on it), plus 2 cm, rounded out to 5 cm. */
const SECTION_EXTENT = (() => {
  let rMin = Infinity, rMax = -Infinity, zMin = Infinity, zMax = -Infinity;
  for (let k = 0; k <= 90; k++) {
    for (const [R, Z] of windingOutline((k / 90) * ((2 * Math.PI) / NFP))) {
      rMin = Math.min(rMin, R); rMax = Math.max(rMax, R); zMin = Math.min(zMin, Z); zMax = Math.max(zMax, Z);
    }
  }
  const down = (v: number) => Math.floor((v - 0.02) / 0.05) * 0.05, up = (v: number) => Math.ceil((v + 0.02) / 0.05) * 0.05;
  return { rMin: down(rMin), rMax: up(rMax), zMin: down(zMin), zMax: up(zMax) };
})();

function boundaryOutline(phi: number): [number, number][] {
  return Array.from({ length: 200 }, (_, j) => {
    const p = surfacePoint(BOUNDARY, (2 * Math.PI * j) / 200, phi).position;
    return [Math.hypot(p.x, p.y), p.z];
  });
}

export function WindingSurfaceStep({ nav }: { nav: StepNav }) {
  const [deg, setDeg] = useState(0);
  const winding = useMemo(() => windingSurfaceView(solve(CHOSEN), 0.85), []);
  const phi = (deg * Math.PI) / 180;
  const outlines = useMemo(
    () => [
      { points: windingOutline(phi), className: "winding-outline" },
      { points: boundaryOutline(phi), className: "boundary-outline" },
    ],
    [phi],
  );
  const ratio = RC.settings.requirements.regcoil_winding_surface_plasma_distance;
  const tex = (t: string) => <Equation display={false} tex={t} />;
  const pseudo = `
surface = boundary pushed outward by d = ${(100 * SEPARATION).toFixed(1)} cm everywhere

for λ in a search (${LS.lambda.length} values tried):
    K = the sheet current on surface that minimizes
        (B·n on the boundary)² + λ·|K|²   # one linear solve
stop when max |K| = ${(TARGET_K / 1e6).toFixed(2)} MA/m   # the current-density limit

lines = ${2 * N_STORED} current lines per field period, equally spaced
coils = the first ${N_STORED} lines, one wire each   # symmetry gives the rest
fit each coil with a Fourier series
scale all currents so the field on the plasma's centre is 1 T`;

  return (
    <div className="split">
      <div className="viz">
        <CoilViewport3D coils={[]} heatPlane={null} surface={PLAIN_SURFACE} outerSurface={winding} height={380} />
        <PotentialLegend />
        <p className="hint">
          The winding surface, coloured by the current potential REGCOIL finds on it (blue and red: opposite signs). The
          plasma (grey) is inside. No coils yet: they are cut from this sheet in Step 5.2. Drag to rotate.
        </p>
        <div className="viz-controls">
          <Slider label="Cross-section at φ" value={deg} min={0} max={360 / NFP} step={2} onChange={setDeg} display={`${deg}°`} />
        </div>
        <div className="section-row">
          <SectionPlot
            series={[]}
            outlines={outlines}
            dots={[]}
            extent={SECTION_EXTENT}
            label={`Cross-section at φ = ${deg}°: the plasma boundary and the winding surface`}
          />
          <div className="hint">
            <p className="outline-legend">
              <span className="swatch-line boundary" /> plasma boundary
              <br />
              <span className="swatch-line winding" /> winding surface, {(100 * SEPARATION).toFixed(1)} cm outside it everywhere
            </p>
          </div>
        </div>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 5.1</p>
          <h2>What REGCOIL does</h2>
          <p>
            REGCOIL makes the <b>first guess</b> of a coilset (Chapter 3). Searching for coils directly is a hard, nonlinear
            optimization. REGCOIL replaces it with a simpler problem built by hand, a <b>human-built surrogate model</b>: let
            current flow anywhere on a surface around the plasma, the <b>winding surface</b>. Finding that continuous sheet of
            current is a linear problem: one matrix solve. Only then is it cut into coils (Step 5.2).
          </p>
        </header>

        <Section title="The colours">
          <ul className="bullets">
            <li>
              The sheet current is described by one number at each point of the surface, the <b>current potential</b>.
              The colours show the part REGCOIL solves for, {tex(String.raw`\Phi_{sv}`)}.
            </li>
            <li>
              Add a steady ramp around the torus (the net current that makes the main field) and you get the total
              potential. The current flows along its level lines; Step 5.2 turns some of them into coils.
            </li>
          </ul>
        </Section>

        <Section title="The algorithm">
          <CodeBlock label="REGCOIL in CoilStellaration, for this example" code={pseudo} />
          <p className="hint">
            d = {ratio.toFixed(3)}·{tex("a")} is one of the example's requirements; {tex("a")} = {(100 * MINOR_RADIUS).toFixed(1)} cm is
            the plasma's minor radius. The limit on the current density comes from the coil-to-coil requirement: it keeps the
            future coils apart.
          </p>
        </Section>

        <Remember>REGCOIL swaps the hard coil problem for a simpler one: a continuous sheet of current around the plasma, found with one linear solve.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
