/**
 * Step 7.1: the task. f : (boundary, requirements) → coilset, with the curated example's real
 * arrays as the inputs and its refined coilset as the answer, laid out as CoilStellaration's
 * ONNX contract names them (README "What to submit").
 */

import { useState } from "react";
import { Section, Segmented } from "../../components/Controls";
import { CodeBlock } from "../../components/CodeBlock";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { CoilViewport3D, ViewCoil } from "../../visualization/CoilViewport3D";
import { METRIC } from "../constraints/constraintData";
import { COILSETS, NFP, PLAIN_SURFACE, drawCoils } from "../field-accuracy/accuracyData";
import { ArrayGrid } from "./ArrayGrid";
import { BOUNDARY_ARRAYS, FIELD_OF, KEYS, N_COILS, TARGET } from "./challengeData";

const REFINED = COILSETS.desc.data;
const N_MODES = REFINED.coil_x_n[0].length;
const ORDER = (N_MODES - 1) / 2;
const COILS: ViewCoil[] = drawCoils(REFINED).map((c) => ({ points: c.points, color: "#1a7334", radius: 0.008 }));
const nPol = BOUNDARY_ARRAYS[0].values.length, nTor = BOUNDARY_ARRAYS[0].values[0].length;

type View = "input" | "output";

export function TaskStep({ nav }: { nav: StepNav }) {
  const [view, setView] = useState<View>("input");
  const tex = (t: string) => <Equation display={false} tex={t} />;
  return (
    <div className="split">
      <div className="viz">
        <CoilViewport3D coils={view === "output" ? COILS : []} heatPlane={null} surface={PLAIN_SURFACE} height={360} />
        <div className="viz-controls">
          <Segmented<View>
            label="Show"
            value={view}
            options={[
              { value: "input", label: "What the model gets" },
              { value: "output", label: "What it must return" },
            ]}
            onChange={setView}
          />
        </div>
        {view === "input" ? (
          <div className="arrays">
            <div className="array-row">
              {BOUNDARY_ARRAYS.map((a) => (
                <ArrayGrid key={a.name} name={a.name} values={a.values} tone="target" rows={`m = 0…${nPol - 1}`} cols={`n = −${(nTor - 1) / 2}…${(nTor - 1) / 2}`} cell={16} />
              ))}
            </div>
            <table className="metric-table">
              <thead>
                <tr>
                  <th scope="col">
                    <code>requirement_metrics</code> [4]
                  </th>
                  <th scope="col">This example</th>
                </tr>
              </thead>
              <tbody>
                {KEYS.map((k) => (
                  <tr key={k}>
                    <th scope="row">
                      <code>{FIELD_OF[k]}</code>
                    </th>
                    <td>
                      {METRIC[k].bound === "min" ? "≥" : "≤"} {METRIC[k].format(TARGET[FIELD_OF[k]])}
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">
                    <code>n_field_periods</code>
                  </th>
                  <td>{NFP}</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>n_coils_per_half_period</code>
                  </th>
                  <td>{N_COILS}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="arrays">
            <div className="array-row">
              {(["coil_x_n", "coil_y_n", "coil_z_n"] as const).map((k) => (
                <ArrayGrid key={k} name={k} values={REFINED[k]} tone="coil" rows={`coil 1…${N_COILS}`} cols={`sin ${ORDER}…sin 1, const, cos 1…cos ${ORDER}`} cell={11} />
              ))}
            </div>
            <table className="metric-table">
              <thead>
                <tr>
                  <th scope="col">
                    <code>currents</code> [{N_COILS}]
                  </th>
                  {REFINED.currents.map((_, i) => (
                    <th scope="col" key={i}>
                      coil {i + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">kA</th>
                  {REFINED.currents.map((c, i) => (
                    <td key={i}>{(c / 1e3).toFixed(1)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="hint">
          Each square is one number, darker for larger magnitude (log scale; blank = exactly 0). Hover for the value.{" "}
          {view === "output" && "The answer shown is the example's refined coilset."}
        </p>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 7.1</p>
          <h2>The task: a boundary in, coils out</h2>
          <Equation tex={String.raw`f:\ (\text{boundary},\ \text{requirements}) \longrightarrow \text{coilset}`} />
          <p>
            Everything so far has been about one direction: given coils, compute their field (Chapter 2), judge it on the
            boundary (3) and check the coils can be built (4). Making the coils is the other direction, and it is slow: an
            optimization per boundary (Chapters 5 and 6). The challenge asks for a model that goes straight from the boundary
            and the requirements to a coilset.
          </p>
        </header>

        <Section title="What the model gets">
          <ul className="bullets">
            <li>
              <b>The boundary</b>, as Fourier coefficients: {tex(String.raw`R = \sum r_{\cos}[m,n]\cos(m\theta - n N_{fp}\varphi)`)}{" "}
              and {tex(String.raw`Z = \sum z_{\sin}[m,n]\sin(m\theta - n N_{fp}\varphi)`)}. Here {nPol} × {nTor} numbers each. The
              example is stellarator-symmetric, so the two other arrays (<code>r_sin</code>, <code>z_cos</code>) are absent.
            </li>
            <li>
              <b>The requirements</b>: the four targets of Chapter 4 and the number of coils per half period. A coilset with a
              different number of coils scores 0.
            </li>
            <li>
              <b>The number of field periods</b> ({NFP} here).
            </li>
          </ul>
        </Section>

        <Section title="What it must return">
          <p>
            For each coil, three Fourier series {tex(String.raw`x(s), y(s), z(s)`)} (Chapter 2), {N_MODES} numbers each here
            (order {ORDER}), and one current. Only the {N_COILS} unique coils are returned: symmetry makes the other{" "}
            {N_COILS * 2 * NFP - N_COILS} (× 2 for stellarator symmetry, × {NFP} field periods).
          </p>
        </Section>

        <Section title="How a model is submitted">
          <p>
            As an ONNX file in a public Hugging Face model repository; the benchmark's Hugging Face Space runs it on the
            held-out examples and scores it.
          </p>
          <CodeBlock
            label="The ONNX contract (CoilStellaration README, “What to submit”)"
            code={`inputs
  boundary_r_cos, boundary_z_sin  float32 [n_pol, n_tor]
  + boundary_r_sin, boundary_z_cos if not symmetric
  requirement_metrics             float32 [4]
  n_field_periods                 int64
  n_coils_per_half_period         int64
outputs
  coil_x_n, coil_y_n, coil_z_n    [n_unique_coils, 2N+1]
  currents                        [n_unique_coils]
metadata
  supported_tracks: "fixed_shape"
                 or "fixed_shape,variable_shape"
file size: at most 50 MiB`}
          />
          <p className="hint">Inputs are unscaled; any normalization happens inside the model.</p>
        </Section>

        <Remember>The model takes a boundary and four requirements, and returns the Fourier coefficients and current of each unique coil.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
