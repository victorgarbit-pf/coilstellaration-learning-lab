/**
 * The page before Chapter 1: what this lab is, and CoilStellaration in a few lines, for ML/AI
 * people. The 3D view is a real boundary and refined coilset from the dataset, chosen for its smooth
 * coils (welcomeData.ts); every fact about the benchmark is one the later chapters cite.
 */

import { useState } from "react";
import { Segmented } from "../../components/Controls";
import { StepLink } from "../../components/StepLink";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { OperatorFlow } from "../../components/OperatorFlow";
import { Remember } from "../../components/Remember";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { welcomeCoils, welcomeSurface } from "./welcomeData";

const COILS: ViewCoil[] = welcomeCoils().map((c) => ({ points: c.points, color: "#1a7334", radius: 0.008 }));
const SURFACE = welcomeSurface();

type View = "input" | "output";

const CHAPTERS: [string, string][] = [
  ["1", "Tokamaks and stellarators: why stellarators need clever coils."],
  ["2", "Coils make fields: how a coil's shape and current give a magnetic field."],
  ["3", "The inverse problem: finding coils for a target, and measuring how well they do."],
  ["4", "Engineering constraints: coils must also be buildable."],
  ["5–6", "REGCOIL and DESC: how the dataset's reference coilsets were made."],
  ["7", "The ML challenge: data, scoring and how to submit a model."],
];

export function WelcomePage({ nav }: { nav: StepNav }) {
  const [view, setView] = useState<View>("output");
  return (
    <div className="split">
      <div className="viz">
        <CoilViewport3D coils={view === "output" ? COILS : []} heatPlane={null} surface={SURFACE} height={420} />
        <div className="viz-controls">
          <Segmented<View>
            label="Show"
            value={view}
            options={[
              { value: "input", label: "The input: a plasma boundary" },
              { value: "output", label: "The output: its coils" },
            ]}
            onChange={setView}
          />
        </div>
        <p className="hint">
          A real example from the CoilStellaration dataset: a plasma boundary (grey) and its 30 coils (green). Drag to
          rotate.
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Start here</p>
          <h2>CoilStellaration basics, for ML people</h2>
          <p>
            A <b>stellarator</b> is a fusion machine that holds a hot plasma in a twisted magnetic field. The field comes from
            a set of carefully shaped coils. <b>CoilStellaration</b> is an ML benchmark: given the shape the
            plasma should have, predict the coils. The <b>plasma boundary</b> is that shape. It also fixes the magnetic
            field inside it (Step 3.2).
          </p>
          <OperatorFlow
            inputs={[
              { kind: "target", title: "Plasma boundary", detail: "a surface, as Fourier coefficients" },
              { kind: "target", title: "Requirements", detail: "accuracy and engineering targets" },
            ]}
            operator="your model"
            operatorDetail="f"
            output={{ kind: "coil", title: "Coilset", detail: "each coil's Fourier coefficients and current" }}
          />
        </header>

        <section className="panel-section">
          <h3>Why it is hard</h3>
          <p>
            For one plasma boundary there are infinitely many coilsets, and no formula gives the best one. Today each new
            shape takes a slow numerical optimization (the dataset used two codes, REGCOIL and DESC). A model that predicts
            good coils directly would skip it.
          </p>
        </section>

        <section className="panel-section">
          <h3>How a prediction is scored</h3>
          <p>Four numbers are measured on the predicted coilset, each against its target in the requirements:</p>
          <ul className="bullets">
            <li>the largest <b>field error</b>, how much the field crosses the plasma boundary: below its target;</li>
            <li>the largest <b>curvature</b> of the coils: below its target;</li>
            <li>the smallest <b>coil-to-coil distance</b>: above its target;</li>
            <li>the smallest <b>coil-to-plasma distance</b>: above its target.</li>
          </ul>
          <p>
            The coilset must also have the required number of coils, or it scores 0. <b>Nothing else is scored</b>: not the
            coils' length, not how close they are to the dataset's own coils. Any coilset that meets all four targets scores
            1. <StepLink to="c4-curvature">Chapter 4</StepLink> explains the four; <StepLink to="c7-scoring">Step 7.2</StepLink>{" "}
            turns them into one score.
          </p>
        </section>

        <section className="panel-section">
          <h3>What this lab covers</h3>
          <p>No fusion background is needed. Each chapter is short and interactive.</p>
          <ol className="chapter-map">
            {CHAPTERS.map(([n, text]) => (
              <li key={n}>
                <span className="chapter-number">{n}</span> {text}
              </li>
            ))}
          </ol>
        </section>

        <Remember>CoilStellaration asks a model to predict a stellarator's coils from the shape of its plasma.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
