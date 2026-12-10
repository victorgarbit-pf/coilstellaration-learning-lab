# Learning journey

What the Learning Lab teaches, chapter by chapter. Mission, audience and design principles are in [`PROJECT.md`](../PROJECT.md); the build order is in [`implementation-plan.md`](implementation-plan.md).

Organize the learning experience around the following concepts. Every step ends with a "What to remember" box holding a single sentence, not a list.

## Vocabulary

Use one word per idea, in every chapter. Define each term once, where it first appears.

| Term | Meaning | Defined in |
| --- | --- | --- |
| centre | the plasma's centre, where REGCOIL's currents are scaled to 1 T (not "magnetic axis") | 5.1 |
| boundary | the target plasma surface (not "flux surface" or "magnetic surface") | 3.2 |
| field error | \|B·n\|/\|B\| on the boundary | 3.2 |
| first guess / refined | the example's REGCOIL and DESC coilsets, by role; REGCOIL and DESC are named only as their source until Chapters 5–6 | 3.2 |
| targets | the four numbers a prediction must reach (the refined coilset's own metrics) | 4.3 |
| requirements | the inputs the dataset's REGCOIL and DESC runs were given; also the model's input (`RequirementMetrics`) in 7.1 | 4.3, 7.1 |

## Start here — CoilStellaration basics for ML people

One page before Chapter 1 (chapter 0, the landing page). Plain language, no fusion background assumed:
- What CoilStellaration is: a benchmark that asks a model for a stellarator's coils, f : (plasma boundary, requirements) → coilset, shown as a flow graph next to a real boundary and its 30 refined coils in 3D. The example is not the curated one of Chapters 3–7: it is a dataset row chosen for smooth, calm-looking coils (`export_welcome.py`), so the first picture does not scare anyone. Two short sentences: "The plasma boundary is that shape. It also fixes the magnetic field inside it (Step 3.2)."
- Why it is hard: for one plasma boundary there are infinitely many coilsets, and no formula gives the best one; today each new shape takes a slow optimization (REGCOIL and DESC, named only as sources). "ML", not "machine learning".
- How a prediction is scored: the four targets named in plain words (largest field error and curvature below theirs, smallest coil-to-coil and coil-to-plasma distances above theirs), the coil count (else 0), and **nothing else**: not coil length, not closeness to the dataset's coils; any coilset meeting all four scores 1. Links to Chapter 4 and Step 7.2.
- A one-line map of the chapters.

## Chapter 1 — Tokamak vs. stellarator

One page, no steps. Two ways to make fusion: a tokamak and a stellarator.

- An animation for each, the coils swept round the torus one by one. Tokamak: identical flat rings (a simplified illustration, said so), then the plasma current as a yellow ring. Stellarator: the 30 real, twisted coils of the "Start here" example, so it cannot be mistaken for a tokamak.
- The plasma sits in a donut-shaped vessel; coils around that donut make the field. Two bullets: a tokamak gets the twist from a plasma current, a stellarator from the shape of its coils alone.
- A design/operation table, green cells for an advantage and red for a difficulty, with no legend or Easy/Hard labels: a tokamak has simple flat coils but needs a large plasma current (pulsed, disruptions); a stellarator is the opposite (twisted 3D coils found by optimization; no plasma current, can run continuously).
- End on why the course is about coils.

No field strengths, field-line tracing or drifts. Do not spend time on fusion history, plasma heating or reactor physics.

## Chapter 2 — Coils make fields: Biot–Savart, from a wire to a coilset

This is the first major interactive visualization and should be implemented first.

The central concept:

Given a current-carrying wire, its geometry and evaluation points, compute the resulting magnetic field.

Introduce the Biot–Savart law:

\[
\mathbf B(\mathbf x) =
\frac{\mu_0 I}{4\pi}
\oint_C
\frac{d\boldsymbol\ell \times
(\mathbf x-\mathbf r)}
{|\mathbf x-\mathbf r|^3}
\]

Explain:
- What a current-carrying wire is.
- Why wire geometry matters.
- Why current magnitude matters.
- How magnetic field contributions add.
- How the magnetic field changes with position.

The chapter is purely intuitive and forward only: a coil and its current in, the field out. No target field and no optimization (the inverse problem opens Chapter 3). It evolves through three steps, after a short introduction: a wire closed into a coil, a Fourier description, a 3D coilset. (2.1 and 2.2 used to be separate steps, a wire and a closed coil; a reviewer found them too alike, so the closed coil is now the second half of 2.1, and the old link #closed-coil opens 2.1 already closed.)

### Step 2.0 — Examples

A short, non-interactive page before the first wire ("Examples" in the step bar), titled "Coils make fields". Three examples, each with a small illustration and two lines, "coil" and "field": a scrapyard crane (a disc electromagnet lifting scrap), an MRI scanner (with a patient lying in the bore), a stellarator (the CoilStellaration example). Each "field" line gives a strength, and a small bar chart under the cards (linear, 0–10 T, field blue) compares them: a crane about 1 T, MRI up to 3 T in hospitals, a stellarator reactor up to 10 T (strengths given by the reviewer), so the reader sees how strong a reactor's field must be. Under the flow graph, the Biot–Savart formula itself (the same as in 2.1, where each symbol is explained). Say briefly where Biot–Savart is not enough (iron and magnets, fast-changing currents). No inverse problem here. The one thing to remember: "Biot–Savart is a formula that computes the magnetic field produced by a coil carrying a current." Keep it to one screen.

### Step 2.1 — From a wire to a coil

Start by defining Biot–Savart, before any wire: a fixed law that takes the shape of a wire and the current through it and returns the magnetic field everywhere in space. Show it as a flow graph, not code: two input boxes (coil geometry: where the coil is [m]; current [A]), an arrow labelled Biot–Savart, an output box (magnetic field [T]). Keep the graph abstract: no evaluation points or grids.

Then show a wire represented by an open curve in a 2D plane. It starts straight with a small current (100 A), so a weak field curls round it; the learner raises it.

Keep the view focused on the operator (coil + current → field): no grid nodes, contour layers or other toggles. Draw the wire thick, in green. Show the current as yellow electrons drifting along the wire (twice as fast on the open wire as later) (opposite to the conventional current), drawn as short glowing streaks that move by a dash offset only, so the animation costs nothing. The wire follows the pointer at once; the field's response is dragged (it trails for a moment) so the learner sees it evolve. Say that this lag is a visual effect, and keep the probe readout exact.

Allow users to:
- Drag control points freely.
- Change current magnitude.
- Reverse current direction.
- Observe the resulting magnetic field.
- See arrows through the plane curl round the wire, up on one side (blue) and down on the other (red).
- Close the wire into a coil: a button animates the wire bending at constant length into a circle, then growing to the starting circle of 8 nodes, with the exact field recomputed every frame. **Closing is required**: until then the Next button is disabled and says "Close the wire into a coil first."

Once closed, the same step becomes "A closed coil": the 8 nodes drag freely (no target and no mismatch: the learner's coil is what 2.2 smooths), the try-it list turns to reshaping (grow, shrink, dent, reverse, more current), the law gets its closed-curve ∮, and a short section says what the colours and the arrows show: the colours are only the part of the field through the plane, B_z; the arrows show the whole field, up through the plane inside the coil (blue) and down outside it (red), curling round the wire. "Open it again" goes back to the straight wire; Reset goes back to the starting circle. One "What to remember" covers both: Biot–Savart turns a wire's shape and current into the field; closed into a coil, the fields of all its pieces add up inside it.

Display the signed out-of-plane magnetic field component:

\[
B_z(x,y)
\]

The view is 3D only: the camera swings from straight above to an angle, showing the B_z plane with the wire or coil (its handles drag on the plane) and, on a grid of points, static arrows along short pieces of the exact field line through each point. The current slider sits inside the plot. Arrow size grows with |B| on the colours' log scale, so raising the current makes every arrow bigger. The colour scale spends its range on the coil's inside (about 1.6 decades, 50 µT to 2 mT), so a dent or a stretch visibly changes the field inside; an earlier three-decade range made the inside one flat shade whatever the shape (reviewer comment).

The heatmap must be calculated using a numerical Biot–Savart implementation, not a decorative or manually generated pattern.

The wire can be represented as a piecewise-linear curve.

### Step 2.2 — Closed Fourier coil in 2D

Only about the description: nodes → Fourier. No flow graph. The learner's own coil from 2.1 is shown with its nodes, which can still be dragged here; nothing Fourier is shown until they press "Smooth out". The button stays disabled while the coil is still the starting circle (no node moved more than 3 cm): a circle needs one mode, so most of its coefficients would be zero, and learners who had not realised the nodes could move saw nothing interesting (reviewer comment). A line asks them to dent or stretch the coil first. Then the smooth curve appears (N = 3: 14 numbers instead of 16, smooth and closed by construction), with the series written out explicitly in cos and sin terms (x(s) = x₀ + x_c1 cos s + x_s1 sin s + …) and the coefficients folded away under "Show your coefficients".

Under the field view, a pros/cons table compares nodes, splines and Fourier: Fourier is closed and smooth by construction, coarse-to-fine (N is a single knob), has exact derivatives (length and curvature, Chapter 4), is a fixed-size vector, and is the layout DESC and CoilStellaration use; its cost is that it is global (a coefficient moves the whole coil) and sharp features need many modes.

Fourier modes should be treated as a familiar numerical representation, not a topic requiring a lengthy mathematical introduction.

### Step 2.3 — Fourier coil in 3D

Extend the same concept into three dimensions.

Represent the coil as:

\[
\mathbf r(t) =
\begin{pmatrix}
x(t)\\
y(t)\\
z(t)
\end{pmatrix}
\]

Introduce the actual Fourier coil representation used by DESC and CoilStellaration.

Use the real refined (DESC) coilset of the example and build it in four stages, animated, with a button for each (6, 12, 24, 36; no count skipped): the **6 stored coils** (enough to describe this stellarator) → **12 by stellarator symmetry**: the 6 turn by π about the horizontal line at φ = π/N_fp (a reflection through that plane followed by z → −z), sliding into place as one block, reversed and with negated currents → **24, then 36, by field periods**: that block of 12 is copied round the torus one period at a time, each copy rotating on from the previous block. Only coils that have finished moving add to the field. The description says how many numbers this is: Fourier modes up to N = 7, so 15 numbers per dimension (x, y, z), exactly 45 per coil, and 270 degrees of freedom for the 6 independent coils (plus one current per coil).

Show how the coils generate a magnetic field: |B·n|, the field through a surface stretched across one coil like a soap film (the coil's plane, bent toroidally to follow it), in 3D and in a synced flat (R, Z) view. The surface steps over the 6 stored coils only (six buttons 1–6: a discrete choice) and shows the field inside that coil only. Its colours are on a log scale between the 5th and 99th percentiles of that view (shown on the legend), so the variation is visible. Write the 3D series explicitly in cos and sin terms, as in 2.2.

Make the two symmetries visible (reviewer comment: it was not clear which two symmetries were used). Grey guides in 3D:
- always, the plasma's centre line, a simple 3D "spine" (the middle of the target boundary's cross-sections, its m = 0 Fourier terms; it wobbles about ±5 cm in R and Z; not called the magnetic axis);
- during the stellarator-symmetry stage, the symmetry plane φ = π/N_fp (see-through) and the line of the half turn (horizontal, in that plane, at z = 0), which the centre line crosses;
- from the field-period stages, the vertical axis the period block turns about (120°), and each period as a see-through "cake slice" with grey walls: the slice being copied turns with its 12 coils like a piece of cake moved into place; the slices already in place stay faint, and the last copy completes the torus (user's suggestion). When the sweep ends, these construction guides (axis, walls) are removed, leaving the finished coilset and its centre line.

A short section "Two symmetries" names each operation: a half turn about the line in the grey plane (a mirror in that plane, then upside down): half a period → a whole one; a turn of 120° about the vertical axis: one period → three. The sweep captions name the plane, line or axis shown.

Explain the distinction between:
- Unique coils stored in a coilset.
- Additional coils generated through stellarator symmetry and field-period replication.

This final step should establish the geometric representation used in the benchmark.

Keep the same visual language and computational operator throughout the three steps.

## Chapter 3 — The inverse problem and magnetic field accuracy

Introduce the concept of a plasma boundary and its surface normals.

Explain that the magnetic field should be tangent to the target plasma boundary.

Introduce:

\[
B_n = \mathbf B\cdot\mathbf n
\]

Create an interactive visualization showing the signed normal magnetic field over a plasma surface.

Explain:
- What the surface normal is.
- Why the normal component matters.
- What a large normal field error means.

Show how the magnetic field error changes when using different coil configurations.

Four steps. The first two are the inverse problem in 2D; the other two are on the curated real example (boundary, REGCOIL and DESC coilsets, exported metrics). Wording: "the direction of the magnetic field", never "field lines".

- **3.0 The inverse problem.** Static, no interaction. Chapter 2 went coil → field; design goes field → coil, the **inverse problem** of Biot–Savart. Wording: "a target field is given". The flow graphs: Chapter 2's graph and the inverse one below it, the arrow reversed and labelled only "no formula for this"; then the loop that solves it with the forward law (a guessed coil + current → Biot–Savart → its field; its field and the target field in one column, both feeding the mismatch; adjust the coil, repeat). No separate "no formula" card. The bridge, "For a real stellarator": the target is not a field map but a boundary the field must not cross, and a boundary is an easier way to ask for a field: coils whose field runs along it everywhere have automatically made the target field inside it.

- **3.1 A target field.** The field of a hidden coil shaped like a typical stellarator plasma cross-section at φ = 0 (a bean; illustrative, said so under Simplifications, never revealed on screen), shown read-only with a mismatch number. One button, "Find the coil", runs a small optimizer (with its loss curve) until the mismatch is small. It runs slowly enough to follow (one iteration every 0.4 s, the coil gliding between iterates, about 6 s in all; it used to finish in under half a second). Once the optimizer has finished, the button is disabled until Reset ("The optimizer has finished. Press Reset to start again."); stopping by hand mid-run lets it continue. Say that this works because the problem is small and flat (2D, 16 numbers) and does not scale to 3D stellarator coils: Chapters 5 and 6 show the tools that do.
- **3.2 The boundary and its normal.** The real boundary in 3D with its outward normals. The learner picks a point (θ, φ) and sees the DESC coils' field there, with |B|, B·n and |B·n|/|B| inside the 3D view, and the arrow legend (normal, field) inside the view too. One short section, "B·n: one number for the match": B is the field the coils make, n the normal of the target boundary; the target field runs along its own boundary (B·n = 0 there), so B·n of the coils' field measures how well they make the target boundary, hence the target field. Why that holds (CoilStellaration works in vacuum, only the coils make the field, `metrics_utils_v2.py`, see architecture.md) is said in 3.0's bridge, not repeated. (Background, not shown: ∇²Φ = 0 with ∂Φ/∂n = 0 has only ∇Φ = 0, plus the one harmonic field circling the torus, whose strength the net coil current sets.) The boundary's Fourier description is only mentioned in one line of the header: its card (formula with m, n, N_fp) was removed, as terms not introduced anywhere else (reviewer comment).
- **3.3 B·n: two coilsets compared** (heading "Which coilset is better?"). The better coilset has the smaller B·n: its field crosses the boundary less, so it reproduces the field it was asked to make more closely. The boundary coloured by signed B·n/|B| (blue: the field leaves, red: it enters), in 3D (the unrolled map was removed: too much in one column), with a toggle between the example's two coilsets. CoilStellaration's metric (`normalized_field_error`, max and mean) in a two-column table; the app's own values match it node by node on CoilStellaration's grid (tested, said under Simplifications). Say plainly that the accuracy metric is the largest value of |B·n|/|B| over the whole boundary.

  Below, the dynamic part: **"What B·n measures"**, without field lines or colours (no physics beyond "an arrow and a boundary"). The real cross-section of the target boundary half a field period round (φ = π/N_fp, the grey plane of 2.3), dashed, with 14 blue arrows of equal length sitting on it: the direction of an **illustrative** field (said so on the figure), each tilted through the boundary at random (15°–45°, in or out; fixed seed). Only when the learner clicks "▶ Improve the coils" do the arrows turn, by the same angle at every step (an illustrative pace, so they keep moving visibly to the end), until they lie along the boundary; a plot below shows the largest field error falling from 70% to 0.34% over 14 iterations, slowly at first and then faster, since the error shown is exactly the arrows' tilt, past two reference lines, the real first guess and refined coilsets' largest errors. The button is disabled once finished, until Reset. (Coloured bars for the part through the boundary, and a red/blue boundary, were tried and removed: they confused more than they helped.)

Chapter 3 comes before REGCOIL (Chapter 5) and DESC (Chapter 6), so it names the two coilsets by role, **first guess** and **refined** ("the first guess improved by an optimizer"), and mentions REGCOIL and DESC only as their source, with a pointer to those chapters. Chapters 5 and 6 then point back to 3.3 for the field-error drop.

## Chapter 4 — Engineering constraints

Explain why a coilset cannot simply minimize magnetic error.

Introduce:
- Maximum coil curvature.
- Minimum coil-to-coil distance.
- Minimum coil-to-plasma distance.
- Magnetic field error.

Use simple geometry visualizations to show what each metric measures.

Explain the trade-offs between physical accuracy and engineering feasibility.

Connect each metric to the actual CoilStellaration benchmark requirements.

Three steps, all on the curated example, every metric computed as CoilStellaration does and tested against the export. Each of 4.1 and 4.2 gives the intuition first (a plain 2D sketch, two sentences), then the benchmark metric in words, then the formulas folded away. Lengths are "normalized" by the minor radius, typeset $a$.

- **4.1 Curvature.** Sketch: a gentle bend with a large touching circle (low curvature) next to a sharp bend with a small one (high curvature). Then signed curvature along each coil (DESC's definition), the osculating circle, the tightest bend, against the target.
- **4.2 Distances.** Sketch: coil to plasma in a cross-section (purple), coil to coil seen from above (orange). Then the closest pairs of the real coilsets, shown in every field period, in the same two colours (red below the target). The metric table marks each value green ✓ when it meets its target, red ✗ when not. The two pull opposite ways, said in words (no scaling slider).
- **4.3 Trade-off and targets.** Short text, intuition only: to push B·n down the coils must follow the boundary more closely, so they bend tighter, move closer to the plasma and crowd together (with the real numbers); accuracy is bought with engineering margin. One sentence on the targets, the `RequirementMetrics` folded away. The straight line from the first guess to the refined coilset (t from 0 to 1, no further) plays only when the learner presses Play (Play/Pause, a slider to scrub; it used to start on arrival), with a radar chart in the text column, right after the trade-off bullets, so it sits beside the (sticky) 3D view and the two animate side by side: one axis per metric, the margin to the target (value/target for a lower bound, target/value for an upper bound, so outward is better), the target as a dashed polygon at 1, the first guess in grey, the current blend in green with red dots on missed targets. Field error grows outward while the three engineering axes shrink. The benchmark targets are the refined coilset's own metrics, so at t = 1 the polygon lies on the target. "What the benchmark asks" states in words that the score depends on the four targets only (and the coil count), naming each with its direction; nothing else counts, not even coil length.

  **4.3 versus Chapter 6, kept apart on purpose.** 4.3 says *what* is asked, for any method: the trade-off between field accuracy and engineering margin, the problem as a generic min … s.t. … (with the two ways to impose a limit: as a constraint, or as a penalty in the loss), and the four targets, seen only at the two end points (first guess, refined) and a straight line between them, labelled as such. Chapter 6 says *how* one real tool does it: DESC's exact loss (length and quadratic flux, λ), its bounds and fixed total current, its optimizer (augmented Lagrangian: the penalty option, with growing weights), and the real path, one accepted state at a time. Neither repeats the other; they link instead (`components/StepLink`): 4.3's play hint and its Simplifications point to 6.2 for the real path, its "Where the constraints go" to 6.1 for DESC's choice; 6.1 opens by pointing back to 4.3's general problem and names which of its options DESC takes; 6.2's "Chapter 4, seen from inside" links back to 4.3.

  A section **"Where the constraints go"** (reviewer question: in the loss, or somewhere else?) writes the design as one problem, with nothing specific to Chapter 6: min over the coils' coefficients and currents of f = the field error (B·n on the boundary), s.t. max curvature ≤ κ*, coil–plasma distance ≥ d*_cp, coil–coil distance ≥ d*_cc (the number of coils fixed beforehand). The loss is pushed down; the limits only have to hold. An optimizer can keep them as constraints, or move them into the loss as penalties that grow when a limit is broken (e.g. f + w·max(0, κ_max − κ*)²; a larger w respects the limit more strictly at the cost of field error). The benchmark only checks the final coilset against all four targets; Chapters 5 and 6 show what two real tools choose.

## Chapter 5 — REGCOIL

Explain REGCOIL as a computational approach to generating an initial coil configuration.

The important idea:

Instead of directly optimizing discrete 3D coil curves, REGCOIL solves a more tractable continuous surface-current problem.

Explain the pipeline:

1. Define a winding surface outside the plasma.
2. Solve for a continuous surface current.
3. Represent the current through a current potential.
4. Extract contours of the potential.
5. Convert these contours into discrete coils.

Introduce the conceptual optimization:

\[
\min_{\mathbf x}
\|A\mathbf x-\mathbf b\|^2
+
\lambda\|L\mathbf x+\mathbf c\|^2
\]

Explain the role of regularization.

Build an interactive visualization showing:
- The winding surface.
- The current potential.
- Contour lines.
- Extracted filamentary coils.

Do not implement a fake REGCOIL solver in JavaScript and present it as the actual program.

Use actual outputs from the official CoilStellaration example when possible.

Two steps, all from CoilStellaration's own REGCOIL run for the example (`scientific-data/export_regcoil.py`). Show the continuous current first and the coils only once it is cut; no λ sweep on screen. The current potential's single-valued part Φ_sv is drawn red–blue in both steps (a palette exception the reviewer asked for).

- **5.1 What REGCOIL does.** REGCOIL framed as a *human-built surrogate model*: it swaps the hard nonlinear coil problem for a continuous sheet of current found with one linear solve. The winding surface 11.3 cm (0.708 $a$) outside the plasma, coloured by Φ_sv of the chosen solve, with the plasma inside; no coils. Two bullets on the colours: Φ_sv is the part REGCOIL solves for; plus a steady ramp round the torus it is the total potential, whose level lines the current follows. The cross-section at any φ stays (boundary and winding surface in two greys). A pseudo-algorithm: surface pushed out by d; for λ in a search (9 values), one linear solve for the sheet current K minimizing B·n² + λ|K|², stopping when max |K| reaches the limit (2.14 MA/m); 12 current lines per period, 6 kept, Fourier-fitted, currents scaled to 1 T.
- **5.2 From sheet to coils.** The cutting, on the same Φ_sv colours: the 12 cut lines per period (level lines of the total potential, equally spaced in current) on the unrolled surface and on the 3D winding surface, the 6 kept. The fitted coils lie within 5.1 mm of their lines, so they are not drawn separately (formerly a tab that looked identical). Chapter 3's first guess is reproduced to 0.25 µm; the sheet's ~8% field error becomes 19.9% for the coils. Then strengths and limits in a few sentences (the former Step 5.3): fast, one best answer per λ, no starting guess; the main weakness is coil complexity, with nothing REGCOIL minimizes controlling the bends. Current-potential methods have been developed further: QUADCOIL (Fu et al., Nuclear Fusion 2025, arXiv:2408.08267) adds quadratic objectives and constraints, including a curvature proxy. The old id `c5-pros-cons` opens 5.2.

## Chapter 6 — DESC

Explain DESC as a tool for refining the coil configuration.

DESC's goal in CoilStellaration: given an initial coilset (from REGCOIL), minimize the normal field error B·n on the plasma boundary and the coil length, subject to the engineering constraints of Chapter 4. Concretely (`coilset_optimization_utils.py`, `optimize_filamentary_coilset`, c60811b), the objective is a weighted sum λ·`CoilLength` + (1 − λ)·`QuadraticFlux` (squared B·n over the boundary), with λ set per sample by the requirement `desc_objective_lambda_log10` (λ ≈ 0.1 for the curated example, so mostly B·n). The constraints are minimum coil–coil distance, minimum coil–plasma distance, maximum curvature, and a fixed total coil current. Show this trade-off: shorter coils versus a smaller field error.

The central concept:

REGCOIL provides an initial coilset. DESC performs constrained optimization on the discrete coil geometry.

Explain:
- Initial guesses.
- Objective functions.
- Constraints.
- Gradients.
- Nonlinear optimization.
- Why optimization may be difficult.

Build an interactive visualization comparing:
- REGCOIL initialization.
- DESC-refined coilset.

If actual optimization trajectories are available, expose them through a timeline.

Show metric changes throughout the process.

Do not fabricate intermediate optimization states by simply interpolating between initial and final geometries.

Do not attempt to teach the complete MHD equilibrium formulation of DESC.

Three steps, from a real re-run of CoilStellaration's DESC refinement for the example (`scientific-data/export_desc_history.py`, 40 iterations; every state shown is one the optimizer accepted):

- **6.1 The optimization problem.** The objective λ·length + (1 − λ)·quadratic flux with the example's λ = 0.096; the constraints (coil–coil ≥ 0.451 a, coil–plasma ≥ 0.606 a, curvature ≤ 3.71/a, fixed sum of currents) next to their values on the starting coilset (field error 20.1%). Say that coil length is in DESC's loss, not in the benchmark: a shorter coilset scores no better (link to 4.3).
- **6.2 The run, step by step.** A slider and Play at the top of the text column (left), the four curves directly below it, so they stay visible next to the (sticky) 3D view. Over the 40 recorded states: coils and B·n on the boundary, the objective terms, largest field error, distances and curvature against the step. The objective falls fivefold by step 10, tenfold by step 40; the largest field error first rises; the curvature ends 2.4% over its limit.
- **6.3 Where it ends.** Step 40 against the dataset's refined coilset: field error 7.0% vs 2.8%; the coil shapes are not yet the dataset's (the largest gap between a coil and its dataset counterpart fell from 1.07 to 0.34, normalized by $a$). Stated plainly: a partial run (40 of up to 500 iterations).

## Chapter 7 — The CoilStellaration ML challenge

Explain the actual machine learning problem.

The conceptual mapping is:

\[
f:
(\text{plasma boundary},\text{requirements})
\longrightarrow
\text{coilset}
\]

Explain:
- Input data.
- Boundary representation.
- Engineering requirements.
- Coilset representation.
- Dataset structure.
- Fixed-shape and variable-shape tracks.
- Evaluation metrics.
- Benchmark scoring.
- Model submission format.

Use the official repository as the source of truth.

Discuss possible ML approaches:
- Direct supervised prediction.
- Residual learning from REGCOIL to DESC.
- Generative models.
- Physics-informed objectives.
- Constraint-aware architectures.
- Equivariant architectures.
- Learning optimizer initializations.

Distinguish research ideas from established benchmark solutions.

Four steps:

- **7.1 The task.** f : (boundary, requirements) → coilset, with the example's real arrays (r_cos and z_sin 5 × 9, four targets, NFP, coil count) and the refined coilset as the answer (6 × 15 per coordinate, 6 currents). The ONNX submission contract.
- **7.2 Scoring.** CoilStellaration's scoring run live on the coilsets of Chapters 3–4: the first guess meets three targets but scores 0.002; blends and scalings show that near misses score well but are not strictly feasible; a wrong coil count scores 0. The header says only the four metrics and the coil count are scored: not coil length, not closeness to the dataset's coils.
- **7.3 Data and tracks.** The two datasets, train and eval, the fixed_shape and variable_shape tracks, the strata, the five eval-set diagnostics (on a toy set of five predictions, labelled as such), and the leaderboard ranking.
- **7.4 Approaches.** What the repository ships (supervised baselines, DESC refinement as a diagnostic), kept apart from research ideas. A measured motivation: equal coefficient errors score differently (× 0.99 vs × 1.01: 0.56 vs 0.77).
