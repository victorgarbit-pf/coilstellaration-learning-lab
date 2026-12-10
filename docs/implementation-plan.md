# Implementation plan

How the Learning Lab gets built. What it is for is in [`PROJECT.md`](../PROJECT.md); what it teaches is in [`learning-journey.md`](learning-journey.md). Current progress is in the status table of [`README.md`](../README.md).

## 1. First implementation task: Biot–Savart Explorer

Do not implement the entire project at once.

Start by building only the four-stage Biot–Savart Explorer ([learning journey, Chapter 2](learning-journey.md#chapter-2--biotsavart-the-forward-operator)).

### Required functionality

1. Open 2D wire with draggable control points.
2. Closed 2D coil with draggable control points.
3. Closed 2D Fourier coil with editable coefficients.
4. Closed 3D Fourier coil with an interactive 3D viewport.

For the 2D experiments:
- Numerically compute the Biot–Savart field.
- Display signed \(B_z\) as a heatmap.
- Update immediately after geometry changes.
- Allow current magnitude and direction to change.

For the 3D experiment:
- Display the 3D coil.
- Allow camera rotation and zoom.
- Display magnetic field vectors at selected evaluation points.
- Show the actual relationship between Fourier coefficients and the 3D curve.

### Technical requirements

Use:
- TypeScript.
- React.
- A maintainable component architecture.
- A lightweight 2D visualization library or custom Canvas/SVG rendering.
- Three.js or React Three Fiber for 3D visualization.

Choose the simplest architecture that can support the planned experiments.

Avoid unnecessary backend infrastructure.

Keep scientific computations separate from rendering components.

Implement numerical functions with clear inputs and outputs.

For example:

```typescript
function biotSavart(
  coil: CoilGeometry,
  current: number,
  evaluationPoints: Vector3[]
): Vector3[]
```

Use numerical discretization of the filament integral.

Pay attention to:
- Segment length.
- Numerical stability.
- Points too close to the wire.
- Consistent current orientation.
- Correct field direction.
- Superposition.

Include unit tests for the numerical implementation.

### UX requirements

The stages (2.0 context, then 2.1–2.4) should be presented as one continuous experience with a step navigator.

The user should be able to move backwards and forwards.

Use a consistent split layout:
- Explanation and its controls on the left (read).
- Visualization on the right (play); stacked, visualization first, on narrow screens.

Provide:
- Reset controls.
- Clear axis labels.
- Units.
- A visible current direction.
- A legend for the magnetic field heatmap.
- A compact equation.
- Python-style pseudocode.

Keep the interface uncluttered.

### Scientific correctness

This is an educational scientific project. Numerical correctness matters more than visual sophistication.

Validate the implementation against analytical results for simple configurations wherever possible.

For example:
- Straight wire.
- Circular current loop on its symmetry axis.

Clearly document the approximations used by the discretized solver.

Do not present the simplified 2D experiments as full stellarator magnetic-field simulations.

## 2. Real CoilStellaration integration

After the Biot–Savart Explorer works, integrate a curated real example from the official repository.

Use the existing examples:

- `examples/run_regcoil.py`
- `examples/run_desc.py`

These examples use the same reference requirements and equilibrium.

The goal is to display:
- Plasma boundary.
- REGCOIL coilset.
- DESC-refined coilset.
- Achieved engineering metrics.

Reuse actual serialized coilsets and evaluation results wherever possible.

Do not invent numerical values.

Keep the educational frontend independent from the heavy scientific Python environment.

A practical architecture is:
- Python scripts prepare and export scientific data.
- The browser consumes static JSON and geometry assets.
- The frontend handles interaction and visualization.

## 3. Repository structure

Start with a clean structure similar to:

```text
coilstellaration-learning-lab/
│
├── README.md
├── AGENTS.md
├── LICENSE
│
├── app/
│   ├── src/
│   │   ├── components/
│   │   ├── experiments/
│   │   │   └── biot-savart/
│   │   ├── physics/
│   │   ├── visualization/
│   │   └── styles/
│   └── public/
│
├── scientific-data/
│   ├── scripts/
│   ├── examples/
│   └── generated/
│
├── docs/
│   ├── learning-journey.md
│   ├── biot-savart.md
│   ├── regcoil.md
│   ├── desc.md
│   └── benchmark.md
│
├── tests/
│
└── prompts/
```

Adapt this if a simpler structure is justified.

## 4. Development methodology

Work incrementally.

### Phase 1
Build the Biot–Savart numerical engine and validate it.

### Phase 2
Build the open-wire 2D heatmap interaction.

### Phase 3
Add closed coils.

### Phase 4
Add 2D Fourier representation.

### Phase 5
Add 3D Fourier coil representation.

Phases 1–5 together form Chapter 2 of the learning journey. From Phase 6 on, the order follows what the benchmark scores before how reference solutions are made: the reader first learns what a model is judged on (Chapters 3, 4, 7), then how REGCOIL and DESC produce the reference coilsets (Chapters 5, 6). Chapter 1 is least tied to the benchmark, so it comes last.

### Phase 6
Integrate a real CoilStellaration example: export the plasma boundary, the REGCOIL coilset, the DESC-refined coilset and both metrics files from `examples/run_regcoil.py` / `examples/run_desc.py` (§2), with provenance. Every later chapter uses this data.

### Phase 7
Add chapter navigation to the app, then Chapter 3 (magnetic field accuracy): signed B·n on the real plasma surface, for the example's first-guess and refined coilsets (made by REGCOIL and DESC, introduced only in Chapters 5–6). Validate the computed field error against the exported metrics.

### Phase 8
Chapter 4 (engineering constraints): curvature, coil-to-coil and coil-to-plasma distances on the real coilsets, with violations shown in red. Validate against the exported metrics.

### Phase 9
Chapter 7 (the CoilStellaration ML challenge): inputs, outputs, tracks, scoring and submission format, using the Phase 6 example as the worked case.

### Phase 10
Chapters 5 and 6 (REGCOIL and DESC visualizations). Settle first what can actually be exported (REGCOIL current potential, DESC iteration history); show only real states.

### Phase 11
Chapter 1 (tokamak vs. stellarator) and complete the educational documentation.

### Phase 12
Review restructure: a "Start here" page before Chapter 1; Chapter 1 cut to one page; Chapter 2 made forward-only; the inverse problem moved to Step 3.1; every "What to remember" cut to one sentence. Steps 2.1 and 2.2 then became a tilted 3D view only, with static arrows through the plane (blue up, red down, size on the colour log scale) and the current slider inside the plot.

### Phase 13
Second review, chapters 0–6: simpler wording; Step 2.4 on the real refined coilset, built 6 → 12 → 36 with the two symmetries animated; Chapter 3 split into 3.0/3.1 and 3.4 removed; Chapter 4 intuition-first (2D sketches, formulas folded away), distances purple/orange, a radar chart in 4.3; Chapter 5 reduced to 3 steps; Chapter 6.2 curves in the right column; the minor radius typeset $a$ and lengths labelled "normalized".

### Phase 14
Third review, chapters 0–4, and the layout: the explanation moves to the left column and the visualisation to the right on every page (CSS `order`, `.split` in global.css); Chapter 0's "Why it is hard" shortened; the formula in 2.0; Step 2.4 built 6 → 12 → 24 → 36 with the DOF count; Chapter 3's loop graph re-laid out, the hidden coil no longer revealed, 3.2 simplified; 4.2's metric table green when a target is met; 4.3 animated and cut to the intuition; a second, smooth-coiled real example (`export_welcome.py`) for the "Start here" figure and Chapter 1's stellarator.

### Phase 15
Fourth review: field strengths in Step 2.0 (a bar chart, 0–10 T); Chapter 5 cut to two steps: 5.1 shows the continuous sheet current as its current potential Φ_sv (red–blue) with the surrogate-model framing, 5.2 the cutting on the same colours plus a short strengths-and-limits paragraph (coil complexity; QUADCOIL).

### Phase 16
External review of Chapters 2–4. Chapter 2 has three steps after 2.0: 2.1 "From a wire to a coil" (the closed coil, formerly 2.2, is its second half; closing is required to move on), 2.2 Fourier (nodes draggable; "Smooth out" only once the coil is reshaped), 2.3 the coilset in 3D with grey guides for the two symmetries (centre line, symmetry plane and half-turn line, turning axis). The 2D field's colour range narrowed to about 1.6 decades. 3.1 paced to about 6 s; 3.2's data card removed; 3.3 gains an illustrative cross-section (`physics/schematicSection.ts`, tested): equal arrows tilted at random through the real boundary section, which "Improve the coils" (on click only) lays down along it while a plot shows the field error fall (field lines, colours and the unrolled map were tried and removed: too much physics, too much in one column); 4.3 states the design problem as min … s.t. … without reference to DESC.

After each phase:
- Run tests.
- Check numerical correctness.
- Check browser performance.
- Review the visual design.
- Update documentation.

Do not jump ahead to the next phase if the current one is not working.

## 5. Coding-agent behavior

Before implementing:
1. Inspect the existing repository.
2. Read the official CoilStellaration repository and relevant source files.
3. Verify the actual Fourier parameterization and coil data structures.
4. Propose the implementation architecture.
5. Identify potential scientific correctness risks.

Then implement Phase 1 and Phase 2 first.

Do not attempt to implement every visualization in one pass.

Make sensible technical decisions independently, but do not invent physics, benchmark metrics or APIs.

If a scientific detail cannot be verified, explicitly document the uncertainty.

The result should be something that an ML engineer can explore, understand and eventually use as a bridge into the official CoilStellaration codebase.
