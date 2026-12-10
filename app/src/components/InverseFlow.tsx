/**
 * Chapter 3's flow graphs: the inverse problem.
 *
 * `InverseFlip` (Step 3.0): Chapter 2's graph and the same graph flipped. Same boxes in the same
 * places, the arrow reversed: field in, coil out. `InverseLoop` (Steps 3.0 and 3.1): how the
 * inverse is actually solved, by running the forward operator in a loop. Your coil → Biot–Savart → its field;
 * its field and the target field (given, drawn dashed) sit in one column and both feed the mismatch;
 * the loop adjusts the coil.
 * Box borders use the data palette: green = coil, yellow = current, blue = field computed,
 * dark dashed = target (a reference).
 */

import { ReactNode } from "react";

function Arrow({ label, detail, reverse = false }: { label: ReactNode; detail?: ReactNode; reverse?: boolean }) {
  return (
    <div className={`flow-arrow${reverse ? " reverse" : ""}`}>
      <span className="flow-op">{label}</span>
      <svg viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true">
        {reverse ? (
          <>
            <line x1="12" y1="8" x2="100" y2="8" />
            <path d="M 14 2 L 0 8 L 14 14 Z" />
          </>
        ) : (
          <>
            <line x1="0" y1="8" x2="88" y2="8" />
            <path d="M 86 2 L 100 8 L 86 14 Z" />
          </>
        )}
      </svg>
      {detail && <span className="flow-op-detail">{detail}</span>}
    </div>
  );
}

/** Two arrows, from the top and bottom boxes on the left, meeting in one arrow to the right. */
function Converge({ label }: { label: ReactNode }) {
  return (
    <div className="flow-converge">
      <svg viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="0,25 20,25 20,75 0,75" />
        <line x1="20" y1="50" x2="52" y2="50" />
      </svg>
      <svg className="flow-converge-head" viewBox="0 0 10 12" aria-hidden="true">
        <path d="M 0 0 L 10 6 L 0 12 Z" />
      </svg>
      <span className="flow-op">{label}</span>
    </div>
  );
}

export function InverseFlip() {
  return (
    <figure className="inverse-flow" aria-label="Flow graph: Biot–Savart forward, and the inverse problem">
      <div className="flip">
        <span className="flip-tag">Chapter 2 · forward</span>
        <div className="flip-row">
          <div className="flow-box flow-coil mini">coil + current</div>
          <Arrow label="Biot–Savart" />
          <div className="flow-box flow-field mini">field</div>
        </div>
        <span className="flip-tag inverse">Chapter 3 · inverse</span>
        <div className="flip-row inverse">
          <div className="flow-box flow-coil mini unknown">coil + current ?</div>
          <Arrow label="" detail="no formula for this" reverse />
          <div className="flow-box flow-target mini">target field</div>
        </div>
      </div>
    </figure>
  );
}

/** The loop that solves the inverse problem with the forward law. Values are shown when given. */
export function InverseLoop({ current, mismatch, feedback }: { current?: ReactNode; mismatch?: ReactNode; feedback: ReactNode }) {
  return (
    <figure className="inverse-flow" aria-label="Flow graph: solving the inverse problem with the forward law, in a loop">
      <div className="solve-grid">
        <div className="flow-inputs">
          <div className="flow-box flow-coil">
            <strong>A guessed coil</strong>
            <span className="flow-detail">its shape [m]</span>
          </div>
          <div className="flow-box flow-current">
            <strong>Current I</strong>
            <span className="flow-detail">amperes [A]</span>
            {current !== undefined && <span className="flow-value">{current}</span>}
          </div>
        </div>
        <Arrow label="Biot–Savart" detail="same law as Chapter 2" />
        <div className="flow-box flow-field solve-its">
          <strong>Its field</strong>
          <span className="flow-detail">computed [T]</span>
        </div>
        <div className="flow-box flow-target solve-target">
          <strong>Target field</strong>
          <span className="flow-detail">given</span>
        </div>
        <Converge label="compare" />
        <div className="flow-box flow-loss solve-loss">
          <strong>Mismatch</strong>
          <span className="flow-detail">0% = same field</span>
          {mismatch !== undefined && <span className="flow-value">{mismatch}</span>}
        </div>
      </div>
      <figcaption className="flow-feedback">
        <span aria-hidden="true">↺</span> {feedback}
      </figcaption>
    </figure>
  );
}
