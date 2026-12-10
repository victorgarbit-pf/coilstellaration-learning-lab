/**
 * Step 2.0: examples of where the Biot–Savart law is used, before the interactive steps. No
 * physics is computed here; the point is that "coil and current in, field out" is everyday
 * engineering.
 */

import { ReactNode } from "react";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { OperatorFlow } from "../../components/OperatorFlow";
import { Remember } from "../../components/Remember";

interface Use {
  name: string;
  coil: string;
  field: string;
  picture: ReactNode;
}

/** Arrowhead marker for the field lines, shared by the three pictures. */
function Defs() {
  return (
    <defs>
      <marker id="ill-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" className="ill-arrowhead" />
      </marker>
    </defs>
  );
}

/**
 * A scrapyard crane: a boom, a cable and a disc electromagnet (a flat coil round an iron core)
 * holding scrap. Field lines leave the bottom of the disc and pass through the scrap.
 */
function Crane() {
  return (
    <svg viewBox="0 0 220 130" className="illustration" role="img" aria-label="A scrapyard crane: an electromagnet disc on a cable lifting scrap metal, with field lines through the scrap">
      <Defs />
      {/* Crane: mast, boom, cable */}
      <path d="M 22 126 L 22 14 L 150 14" className="ill-structure" />
      <path d="M 22 40 L 60 14" className="ill-structure thin" />
      <line x1="140" y1="14" x2="140" y2="42" className="ill-cable" />
      {/* Disc magnet: iron housing, coil turns seen edge-on (current dots) */}
      <rect x="112" y="42" width="56" height="16" rx="3" className="ill-iron" />
      {[118, 126, 134, 146, 154, 162].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="47" width="6" height="7" className="ill-coil-section" />
          <circle cx={x} cy="50.5" r="1.6" className="ill-current" />
        </g>
      ))}
      {/* Scrap held under the magnet */}
      <path d="M 118 62 L 162 60 L 166 72 L 150 78 L 130 76 L 114 70 Z" className="ill-scrap" />
      <path d="M 124 66 L 140 64 M 146 70 L 160 66 M 130 72 L 136 70" className="ill-scrap-line" />
      {/* Field lines: out of the disc, through the scrap, back in */}
      <path d="M 128 58 C 124 84, 156 84, 152 58" className="ill-field" />
      <path d="M 120 58 C 110 100, 170 100, 160 58" className="ill-field" />
      <path d="M 140 82 L 144 82" className="ill-field" markerEnd="url(#ill-arrow)" />
      {/* Scrap heap on the ground */}
      <path d="M 60 126 L 78 108 L 92 114 L 104 104 L 120 116 L 132 110 L 150 126 Z" className="ill-scrap" />
      <line x1="10" y1="126" x2="210" y2="126" className="ill-ground" />
    </svg>
  );
}

/** An MRI scanner cut lengthwise: coils in the walls of the bore, a patient lying inside, a uniform field. */
function Mri() {
  const xs = Array.from({ length: 6 }, (_, k) => 62 + k * 19);
  return (
    <svg viewBox="0 0 220 130" className="illustration" role="img" aria-label="An MRI scanner cut lengthwise: a patient lying in the bore, coils in the walls, straight parallel field lines through the patient">
      <Defs />
      <rect x="48" y="10" width="124" height="30" rx="6" className="ill-housing" />
      <rect x="48" y="90" width="124" height="30" rx="6" className="ill-housing" />
      {xs.map((x) => (
        <g key={x}>
          <circle cx={x + 6} cy="25" r="6" className="ill-coil-section" />
          <circle cx={x + 6} cy="25" r="2" className="ill-current" />
          <circle cx={x + 6} cy="105" r="6" className="ill-coil-section" />
          <path d={`M ${x + 3} 102 L ${x + 9} 108 M ${x + 9} 102 L ${x + 3} 108`} className="ill-current-cross" />
        </g>
      ))}
      {/* Table and patient (head inside the bore, feet out) */}
      <rect x="20" y="80" width="170" height="5" rx="2" className="ill-table" />
      <path d="M 56 79 L 56 70 Q 56 64 64 64 L 140 64 Q 148 64 148 70 L 148 79 Z" className="ill-patient" />
      <circle cx="160" cy="70" r="8" className="ill-patient" />
      <path d="M 40 79 L 40 72 Q 40 68 46 68 L 58 68 L 58 79 Z" className="ill-patient" />
      {[50, 72].map((y) => (
        <line key={y} x1="14" y1={y} x2="206" y2={y} className="ill-field" markerEnd="url(#ill-arrow)" />
      ))}
    </svg>
  );
}

/** A stellarator seen from above: a ring of twisted coils and a field line winding round. */
function Stellarator() {
  const n = 15;
  const coils = Array.from({ length: n }, (_, k) => {
    const t = (2 * Math.PI * k) / n;
    const tilt = 22 * Math.sin(3 * t); // the coils twist back and forth, three times round
    // Each coil crosses the ring (long axis radial), tilted a little.
    return { x: 110 + 44 * Math.cos(t), y: 65 + 44 * 0.92 * Math.sin(t), angle: (t * 180) / Math.PI - 90 + tilt };
  });
  const line = Array.from({ length: 121 }, (_, k) => {
    const t = (2 * Math.PI * k) / 120;
    const r = 44 + 6 * Math.sin(5 * t);
    return `${k === 0 ? "M" : "L"} ${(110 + r * Math.cos(t)).toFixed(1)} ${(65 + r * 0.92 * Math.sin(t)).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 220 130" className="illustration" role="img" aria-label="A stellarator from above: a ring of twisted coils around a torus, and a field line winding round it">
      <Defs />
      <path d={line} className="ill-field" />
      <path d="M 154 62 L 154 70" className="ill-field" markerEnd="url(#ill-arrow)" />
      {coils.map((c, k) => (
        <ellipse key={k} cx={c.x} cy={c.y} rx="5" ry="17" transform={`rotate(${c.angle.toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)})`} className="ill-coil" />
      ))}
    </svg>
  );
}

const USES: Use[] = [
  {
    name: "Scrapyard crane",
    coil: "A flat coil of wire round an iron disc, hanging from the crane.",
    field: "About 1 T: strong enough to lift a car. Switch off the current and the scrap drops.",
    picture: <Crane />,
  },
  {
    name: "MRI scanners",
    coil: "Large superconducting coils in the walls around the patient.",
    field: "Up to 3 T in hospitals, and very uniform inside.",
    picture: <Mri />,
  },
  {
    name: "Stellarators",
    coil: "Dozens of twisted coils round a torus (36 in the example of Step 2.3).",
    field: "Up to 10 T in a stellarator reactor, twisted and shaped precisely enough to hold a plasma.",
    picture: <Stellarator />,
  },
];

/** Field strengths of the three examples, as given by the reviewer (docs/architecture.md, "Not yet verified"). */
const STRENGTHS: { name: string; tesla: number; label: string }[] = [
  { name: "Scrapyard crane", tesla: 1, label: "1 T" },
  { name: "MRI scanner", tesla: 3, label: "up to 3 T" },
  { name: "Stellarator reactor", tesla: 10, label: "up to 10 T" },
];

/** Horizontal bars on a linear 0–10 T axis, in field blue. */
function StrengthBars() {
  const L = 132, W = 220, row = 24, top = 6, max = 10;
  const x = (t: number) => L + (t / max) * W;
  const H = top + STRENGTHS.length * row + 30;
  return (
    <figure className="strength-bars">
      <figcaption>How strong is the field?</figcaption>
      <svg viewBox={`0 0 ${L + W + 70} ${H}`} role="img" aria-label="Field strength: scrapyard crane 1 tesla, MRI scanner up to 3 tesla, stellarator reactor up to 10 tesla">
        {[0, 2, 4, 6, 8, 10].map((t) => (
          <g key={t} className="tick">
            <line x1={x(t)} x2={x(t)} y1={top - 2} y2={top + STRENGTHS.length * row} />
            <text x={x(t)} y={top + STRENGTHS.length * row + 14} textAnchor="middle">{t}</text>
          </g>
        ))}
        <text className="axis-label" x={L + W / 2} y={H - 2} textAnchor="middle">field strength [T]</text>
        {STRENGTHS.map((s, k) => {
          const y = top + k * row + 4;
          return (
            <g key={s.name}>
              <text x={L - 8} y={y + 11} textAnchor="end" className="bar-name">{s.name}</text>
              <rect x={L} y={y} width={x(s.tesla) - L} height={15} className="bar" />
              <text x={x(s.tesla) + 6} y={y + 11} className="bar-value">{s.label}</text>
            </g>
          );
        })}
      </svg>
      <p className="hint">A reactor's coils must make about ten times the field of a crane's magnet.</p>
    </figure>
  );
}

export function IntroStep({ nav }: { nav: StepNav }) {
  return (
    <div className="split">
      <div className="viz intro-viz">
        <h3 className="intro-title">Examples</h3>
        <ul className="uses-grid">
          {USES.map((u) => (
            <li key={u.name} className={u.name === "Stellarators" ? "use-card highlight" : "use-card"}>
              {u.picture}
              <h4>{u.name}</h4>
              <p>
                <span className="use-label coil">Coil</span> {u.coil}
              </p>
              <p>
                <span className="use-label field">Field</span> {u.field}
              </p>
            </li>
          ))}
        </ul>
        <StrengthBars />
        <details className="panel-section details">
          <summary>Where Biot–Savart is not enough</summary>
          <ul className="bullets">
            <li>
              <b>Iron and magnets.</b> Biot–Savart gives the field of the current alone. Iron cores and permanent magnets
              add fields of their own, which engineers compute on top. Stellarator coils have no iron.
            </li>
            <li>
              <b>Fast changes.</b> When currents change so fast that the field has no time to settle (radio antennas,
              microwaves), the field travels as a wave and needs Maxwell's full equations.
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 2.0</p>
          <h2>Coils make fields</h2>
          <p>
            Whenever an electric current flows, it makes a magnetic field. The <b>Biot–Savart law</b> says which field, from
            the shape of the wire and the current through it. Engineers use it every time they design a coil: in
            electromagnets, in hospital scanners and in fusion machines.
          </p>
          <OperatorFlow
            inputs={[
              { kind: "coil", title: "Coil geometry", detail: "where the coil is [m]" },
              { kind: "current", title: "Current I", detail: "amperes [A]" },
            ]}
            operator="Biot–Savart"
            operatorDetail="fixed law"
            output={{ kind: "field", title: "Magnetic field B", detail: "everywhere in space [T]" }}
          />
          <Equation tex={String.raw`\mathbf B(\mathbf x)=\frac{\mu_0 I}{4\pi}\int_C \frac{d\boldsymbol\ell\times(\mathbf x-\mathbf r)}{|\mathbf x-\mathbf r|^3}`} />
          <p className="hint">
            <Equation display={false} tex="C" /> is the wire, <Equation display={false} tex="I" /> the current; Step 2.1
            explains each piece.
          </p>
        </header>

        <Remember>Biot–Savart is a formula that computes the magnetic field produced by a coil carrying a current.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
