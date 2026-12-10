/**
 * The Biot–Savart operator as a flow graph: input boxes → operator arrow → output box,
 * optionally followed by a goal row (compare with a target → loss, and a loop back to the
 * inputs). The same graph appears in every step of Chapter 2; a box marked `changed` is the
 * only thing that differs from the previous step.
 * Box borders use the data palette: green = coil geometry, yellow = current, blue = field.
 */

import { ReactNode } from "react";

export interface FlowBox {
  kind: "coil" | "current" | "field" | "loss" | "target";
  title: ReactNode;
  /** What the quantity is, with units. */
  detail: ReactNode;
  /** Live value, e.g. "500 A". */
  value?: ReactNode;
  /** Highlight as "new in this step". */
  changed?: boolean;
}

export interface FlowGoal {
  /** Text on the down arrow, e.g. "compare with the target field". */
  compare: ReactNode;
  loss: FlowBox;
  /** Text on the loop back to the inputs; omit when nothing is adjusted. */
  feedback?: ReactNode;
}

export function OperatorFlow({ inputs, operator, operatorDetail, output, goal }: {
  inputs: FlowBox[];
  operator: ReactNode;
  operatorDetail?: ReactNode;
  output: FlowBox;
  goal?: FlowGoal;
}) {
  return (
    <figure className="operator-flow-wrap" aria-label="Flow graph">
      <div className="operator-flow">
        <div className="flow-inputs">
          {inputs.map((b, i) => (
            <Box key={i} box={b} />
          ))}
        </div>
        <div className="flow-arrow">
          <span className="flow-op">{operator}</span>
          <svg viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" y1="8" x2="88" y2="8" />
            <path d="M 86 2 L 100 8 L 86 14 Z" />
          </svg>
          {operatorDetail && <span className="flow-op-detail">{operatorDetail}</span>}
        </div>
        <div className="flow-output">
          <Box box={output} />
          {goal && (
            <>
              <div className="flow-down">
                <svg viewBox="0 0 16 30" aria-hidden="true">
                  <line x1="8" y1="0" x2="8" y2="22" />
                  <path d="M 2 20 L 8 30 L 14 20 Z" />
                </svg>
                <span>{goal.compare}</span>
              </div>
              <Box box={goal.loss} />
            </>
          )}
        </div>
      </div>
      {goal?.feedback && (
        <figcaption className="flow-feedback">
          <span aria-hidden="true">↺</span> {goal.feedback}
        </figcaption>
      )}
    </figure>
  );
}

function Box({ box }: { box: FlowBox }) {
  return (
    <div className={`flow-box flow-${box.kind}${box.changed ? " flow-changed" : ""}`}>
      {box.changed && <span className="flow-badge">new in this step</span>}
      <strong>{box.title}</strong>
      <span className="flow-detail">{box.detail}</span>
      {box.value !== undefined && <span className="flow-value">{box.value}</span>}
    </div>
  );
}
