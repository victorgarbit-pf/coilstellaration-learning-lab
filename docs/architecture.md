# Architecture

Status: Phases 1–9, 11 and 12 are implemented: the Biot–Savart engine, the "Start here" page, Chapter 1 (one page: tokamak vs stellarator), all of Chapter 2 (forward only), the export of the curated real example, chapter navigation, Chapter 3 (the inverse problem and field accuracy), Chapter 4 (engineering constraints) and Chapter 7 (the ML challenge). Phase 10: Chapter 5 (REGCOIL) is done from a real REGCOIL run; Chapter 6 (DESC) waits for its export. See the status table in `README.md` and the phase order in `docs/implementation-plan.md` §4.

## 1. What was verified in the official repositories

Reference snapshot: `proximafusion/coilstellaration` at commit `c60811b` (2026-11-16), which pins `desc-opt==0.17.1`. Facts below were read from source, not inferred.

| Fact | Source |
| --- | --- |
| A benchmark prediction is a `Coilset`: `coil_x_n`, `coil_y_n`, `coil_z_n` with shape `[n_unique_coils, 2N+1]`, `currents [n_unique_coils]` (A), `n_field_periods`, `is_stellarator_symmetric`. | `src/coilstellaration/types.py` (`Coilset`) |
| Each coil is a DESC `FourierXYZCoil`: x(s) = Σₙ Xₙ fₙ(s), fₙ = cos(ns) for n ≥ 0 and sin(\|n\|s) for n < 0. Coefficient layout is `[sin N, …, sin 1, const, cos 1, …, cos N]`. Same for y and z. | `types.py` docstring; DESC `geometry/curve.py` (`FourierXYZCurve` uses `FourierSeries(N, NFP=1, sym=False)`, modes −N…N) |
| The curve parameter s spans [0, 2π). A circle is X = R cos s, Y = R sin s. | DESC `coils.py` `FourierXYZCoil` docstring example |
| Only unique coils are stored. Under stellarator symmetry, DESC reflects each coil through the plane with normal (−sin(π/NFP), cos(π/NFP), 0) and then through z = 0. It appends the mirrored coils in **reverse order** with **negated currents**, then rotates the whole half-period block by 2πk/NFP for k = 1…NFP−1. In total there are `n_unique × 2 × NFP` coils. | DESC `coils.py` `CoilSet._compute_position`, `CoilSet.current` (`concatenate([currents, -currents[::-1]])`, `tile(…, NFP)`); `coilset_utils.coilstellaration_from_desc` |
| DESC evaluates `FourierXYZCoil` fields by direct quadrature of the Biot–Savart integral on the smooth curve (`biot_savart_quad`), with a default grid of `2·N·NFP + 5` points per coil. Spline coils use the exact straight-segment formula (`biot_savart_hh`, Hanson & Hirshman 2002). | DESC `coils.py` |
| Benchmark inputs: the plasma boundary (`SurfaceRZFourier`) plus `RequirementMetrics`: `min_normalized_coil_to_coil_distance`, `min_normalized_coil_to_plasma_distance`, `max_normalized_coil_curvature`, `max_normalized_field_error`, `n_coils_per_half_period`. Distances and curvatures are normalized by the minor radius. | `types.py`, `README.md` |
| Field error is \|B·n\|/\|B\| on the plasma surface (`Metrics.normalized_field_error`). | `types.py` |
| Tracks: `fixed_shape` (NFP 3, 5 coils per half period) and `variable_shape` (NFP 2–5, 4–8 coils). Scoring uses soft feasibility with exponential maps and a geometric mean. | `README.md`, `benchmark/scoring*.py` |
| Real example data: `examples/run_regcoil.py` and `examples/run_desc.py` use `requirements_id="DegvKVVq5bPPwbVTAiEhPfR"` and `vmecpp_wout_id="DHTyQRcz3UAR3upPKKvCMfo"`. `run_desc.py` starts from REGCOIL coilset `DPT3MjzMbmJw5VV2mUrWrmQ`. Both write `*_coilset.json` and `*_metrics.json`. | `README.md`, `examples/` |

| The examples' records are linked by exactly one row of the dataset's `results` table (`results/train-part-1.parquet`): requirements `DegvKVVq5bPPwbVTAiEhPfR`, ConStellaration boundary `D7ffWw6bjKVd5sZAEMCMQEs` (VMEC++ wout `DHTyQRcz3UAR3upPKKvCMfo`), REGCOIL coilset `DPT3MjzMbmJw5VV2mUrWrmQ` + metrics `DgxSDsKqjQ7ffuaApMJpLNr`, DESC coilset `DaHxuDio4kswuPXTzRn9E97` + metrics `D7V9ciirUEmP8dTcmHzEwdQ`. Variable-shape track, stratum `tight`. | dataset revision `f505cc8`, read by `scientific-data/export_example.py` |
| `run_desc.py` runs DESC with `maxiter=10`, a demo setting, so its output is not the dataset's DESC coilset. The app uses the dataset's record. | `examples/run_desc.py` |
| In the dataset, `Metrics` fields annotated `Binary` are stored as dapper blobs: `{"dapper_is_blob": true, "file_suffix": ".npy", "content": <base64 .npy>, "content_length": n}`. Other arrays are plain JSON lists. (The c60811b serializer would write plain lists; the stored records came from a different one.) | dataset records; `pydantic_numpy.py` |
| Surface metrics are evaluated on DESC `LinearGrid(M=80, N=80, NFP, sym=True)`: 81 θ values (j+½)π/81 (half poloidal turn) × 161 ζ values i·2π/(161·NFP) (one field period). Nodes are ordered θ fastest. The stored arrays have shape (n_theta, n_zeta), but they are a row-major reshape of node-ordered data, so their 2D layout is scrambled. Values and `surf_eval_coords` stay paired element-wise. | `metrics_utils_v2.py` lines 75, 299, 449; checked numerically in `export_example.py` |
| `coil_eval_params` is DESC `LinearGrid(N=200)`: 401 curve parameters s_k = 2πk/401. | `metrics_utils_v2.py` line 81; checked in `export_example.py` |
| DESC's refinement (`optimize_filamentary_coilset`) starts from the REGCOIL coilset converted to `FourierXYZ`. It minimizes λ·0.1·`CoilLength` (target 0) + (1−λ)·0.1·`QuadraticFlux` (B·n on the plasma boundary, vacuum, target 0), with λ = 10^`desc_objective_lambda_log10` (a per-row requirement, λ ≈ 0.096 for the example). Constraints: `CoilSetMinDistance` ≥ coil–coil distance, `PlasmaCoilSetMinDistance` ≥ coil–plasma distance, a curvature-excess residual (`CoilCurvatureResidual`), and `FixSumCoilCurrent`. Distances and curvature are the normalized requirements times the minor radius. | `coilset_optimization_utils.py` lines 126–262, `data_generation_tasks.py` lines 71, 106 (c60811b); example JSON |
| `normalized_field_error` = \|B·n\|/\|B\| with B the coils' field only (vacuum), n = DESC `n_rho` (unit normal) of the equilibrium's boundary surface, on LinearGrid(M=80, N=80, NFP, sym). | `metrics_utils_v2.py` lines 269–299 |
| The DESC poloidal angle runs opposite to ConStellaration's: θ_DESC = −θ, ζ = φ. With this mapping the app's \|B·n\|/\|B\| (ConStellaration `SurfaceRZFourier` formula, R = Σ r_cos cos(mθ − n·NFP·φ), Z = Σ z_sin sin(mθ − n·NFP·φ)) matches the exported metric for REGCOIL and DESC at all 13,041 nodes within 3×10⁻⁴ (worst 1.3e-4 and 2.0e-4); with θ_DESC = +θ the worst node is off by 0.18. | `surface.test.ts` |
| Example numbers (field error \|B·n\|/\|B\|, max over the surface): REGCOIL 0.199, DESC 0.028. On-axis field ≈ 0.99 T for both (currents scaled for B₀ = 1 T). Minor radius 0.159 m. | exported metrics; `realExample.test.ts` |
| Coil curvature: DESC κ = \|x′×x″\|/\|x′\|³, signed by sign((centre − x)·Frenet normal) with centre = the constant Fourier terms, on the 401 `coil_eval_params`. The benchmark's `max_normalized_coil_curvature` is the largest \|κ\|·a (a = minor radius): a tight concave bend counts too. | DESC `compute/_curve.py` `_curvature` (≈ lines 1150–1160); CoilStellaration `README.md`; `constraints.test.ts` (matches the export to 1e-6 relative) |
| Coil–coil distance: point-to-point minimum over the 401 points of each coil, excluding the coil itself, for the first n_unique·2 coils (one field period), tiled over the periods. Coil–plasma distance: coil points against the boundary on LinearGrid(M=80, N=80, NFP, sym=False), 161 θ × 161 ζ per period, copied to all periods. Both divided by the minor radius. | `metrics_utils_v2.py`, `min_distance_utils.py`, `types.py` lines 597–635; `constraints.test.ts` (9 and 6 digits) |
| A benchmark row's targets (`RequirementMetrics`) are the reference DESC coilset's own metrics (`desc_metrics/...` columns), reduced by `metrics_to_requirement_metrics`, so the reference coilset meets them exactly. They differ from the generation requirements (`reqs/...`). | `data_utils.py` lines 45–51 (`REQUIREMENT_METRICS_COLUMNS`), 579 (`row_to_requirement_metrics`), 601–618 |
| Scoring: violation v = max(0, ±(g − τ)/max(\|τ\|, 1e-6)) (distances lower bounds; curvature and field error upper bounds; non-finite → ∞); soft score exp(−v/α), α = 0.1 (distances, curvature), 0.25 (field error); geometric mean per instance; a wrong coil count scores 0. Eval-set diagnostics: mean, median, p10 (numpy linear quantile), share with S ≥ 0.9, strict feasibility (all v ≤ 1e-3). The leaderboard ranks by strict feasibility, then mean. | `benchmark/scoring.py`, `scoring_types.py`, `README.md` "Run the benchmark"; `app/src/benchmark/scoring.test.ts` |
| Submission: an ONNX model (≤ 50 MiB) in a public Hugging Face repo. Inputs `boundary_r_cos`, `boundary_z_sin` (+ `r_sin`, `z_cos` if not symmetric) float32 [n_pol, n_tor], `requirement_metrics` float32 [4], `n_field_periods`, `n_coils_per_half_period` int64; outputs `coil_x_n`, `coil_y_n`, `coil_z_n` [n_unique_coils, 2N+1], `currents`; metadata `supported_tracks`. | `README.md` "What to submit" |
| The repository's ML baselines: eight model kinds (`mlp`, `res_mlp` and ensembles for fixed_shape; `per_coil`, `masked` and ensembles for variable_shape), input boundary + requirement metrics, lengths divided by the major radius, loss = masked MSE on coil coefficients and currents against the dataset's DESC coilset. One `mlp` checkpoint (fixed_shape) is bundled. No model takes the REGCOIL coilset as input. | `README.md`; `machine_learning/model_definition.py` (`CoilTransform` docstring, `__call__`); `train.py` lines 193, 996–1100 |
| `examples/run_benchmark_scoring.py --desc-maxiters` refines a prediction (or the REGCOIL coilset) with DESC before scoring; the official Space scores the prediction as is. | `README.md` |
| Smooth-coil quadrature (as DESC `biot_savart_quad`) converges exponentially: 64 points per coil reproduce the exported field error to 1e-5, 401 points to 1e-7 (the export's rounding). | `fourierField.test.ts` |
| REGCOIL in CoilStellaration: winding surface = uniform offset of the boundary by `regcoil_winding_surface_plasma_distance` × a (`geometry_option_coil=4`); Φ = Σ φ_mn sin(mθ − nζ) + Gζ/2π; λ chosen so max \|K\| = G/(36 · coil–coil requirement · a) (REGCOIL `general_option=5`, `target_option='max_K'`); 2·n_coils_per_half_period contours of Φ·NFP/G per period at levels (j+½)/12, the first n kept; Fourier fit order 15 (simsopt) then DESC order 10; currents scaled so the mean \|B\| on the axis is 1 T. Rerun here, the coils match the dataset's REGCOIL coilset to 2.5e-7 m in every coefficient. | `regcoil_utils.py` (lines 38–172, 306–348, 364–389, 485–500, 549–587), `regcoil_types.py`, `data_generation_tasks.py` line 144 (c60811b); landreman/regcoil 6f5e3f7; `export_regcoil.py`; `regcoil.test.ts` (Φ grid to 1e-5, max \|K\| for all 9 solves to 1e-3) |
| DESC refinement in CoilStellaration: objective 0.1·λ·`CoilLength` + 0.1·(1 − λ)·`QuadraticFlux` (normalized), constraints `CoilSetMinDistance`, `PlasmaCoilSetMinDistance`, `CoilCurvature` and a fixed sum of currents; optimizer `fmin-auglag-bfgs`, default maxiter 500, 32×32 surface grid, 128-point coil grid. DESC 0.17.1 `Optimizer.optimize` returns `result["history"]`: the initial point and the point after every accepted step. Chapter 6's re-run (maxiter 40, 412 s on CPU, 41 states, step 20 dropped to keep 40) reproduces the metrics in the app to 5 digits. Caveats: the dataset does not record its own settings or iteration count, so this is the closest re-run the code supports, not a replay; the optimizer uses the equilibrium converted from the VMEC++ wout, the metrics the row's stored DESC equilibrium; the REGCOIL start is converted to Fourier order 7. | `coilset_optimization_utils.optimize_filamentary_coilset`, `data_generation_tasks.optimize_coilset_using_desc`, `types.DescOptimizerSettings` (c60811b); DESC `optimize/aug_lagrangian.py`, `optimize/optimizer.py`; `export_desc_history.py`; `descData.test.ts` |

Not yet verified (deferred to the phase that needs it):
- Whether `data_utils.load_metrics_by_id` at c60811b can read the dataset's blob-encoded `Metrics` records. The repo contains no decoder for the dapper blob format, and its deserializer only converts lists. This doesn't affect the app: `export_example.py` decodes the blobs itself with `numpy.load`. It may affect anyone who loads metrics through CoilStellaration.
- How many iterations, and which `DescOptimizerSettings`, produced the dataset's refined coilsets. Chapter 6 says the dataset does not record them.
- The brand values in `app/src/styles/proxima-theme.css`. They are copied from the Proxima monorepo's `stellarator-motion-planner/app/proxima-theme.css` (commit 15dd81b0fe), which says it copied them from `colors_and_type.css` in the Proxima Fusion design system (claude.ai/design project da7239e4). That project returned 404 to this session, so the values were not checked against it directly.
- The tertile cut values of the strata, and whether every NFP × coil-count cell of the variable_shape track is populated. Chapter 7 shows the strata schematically and the track ranges only.
- Whether all ConStellaration boundaries have 5 × 9 coefficient arrays (the ONNX contract allows any [n_pol, n_tor]). Chapter 7 says only that the example's are 5 × 9.
- Leaderboard numbers. None are quoted.
- The field strengths of Step 2.0 (scrapyard crane about 1 T, MRI up to 3 T in hospitals, stellarator reactor up to 10 T) were given by the reviewer; they are not taken from a source file.
- Step 5.2 cites QUADCOIL: L. Fu, E. J. Paul, A. A. Kaptanoglu, A. Bhattacharjee, "Global Stellarator Coil Optimization with Quadratic Constraints and Objectives", Nuclear Fusion (2025), arXiv:2408.08267 (found by web search; the paper itself was not read here). What the app says about it, a current-potential method with quadratic objectives and constraints including a curvature proxy, is from the abstract. The claim that REGCOIL "often" gives overly complex coils is the reviewer's.
- The research ideas in Step 7.4 (physics-informed losses, residual learning, equivariance, generative models, constraint-aware models, learned initializations) are untested here and labelled as ideas.

Styling: `global.css` holds the scientific data palette and layout. `proxima-theme.css` loads after it and applies the brand look (Inter Tight 400/500, navy text, flat hairline cards, 6–8 px radii, teal only for selected state and focus). The theme never changes data colours.

## 2. Architecture

```
coilstellaration_learning_lab/
├── README.md, AGENTS.md, PROJECT.md
├── docs/                      architecture.md, biot-savart.md, learning-journey.md, implementation-plan.md
├── scientific-data/           Python export scripts (uv run); the browser never runs Python
│   ├── export_coilset.py          one coilset from the CoilStellaration dataset → app/src/data/
│   ├── export_example.py          the curated real example: one results row and everything it references
│   ├── export_welcome.py          the "Start here" example: a smooth-coiled results row (boundary + DESC coilset)
│   ├── export_desc_fixture.py     DESC 0.17.1 positions and fields for a coilset (test fixture)
│   ├── export_regcoil.py          CoilStellaration's REGCOIL pipeline for the example, temp dir kept: winding surface,
│   │                              current potential per λ, contours, coils (needs a `regcoil` binary, landreman/regcoil 6f5e3f7)
│   └── export_desc_history.py     (Phase 10, in progress) a real DESC re-run's iterates
└── app/                       Vite + React + TypeScript static site (no backend)
    └── src/
        ├── physics/           pure numerics: no React, no DOM; unit-tested (*.test.ts)
        │   ├── biotSavart.ts      forward operator (exact-segment and midpoint quadrature)
        │   ├── analytic.ts        closed-form references used only by tests
        │   ├── filament.ts        piecewise-linear curves, segment distances, bentWire (Step 2.1's "close the wire")
        │   ├── planarField.ts     B_z on a 2D grid for planar wires
        │   ├── profile.ts         field along a ray, with near/far-field asymptotes
        │   ├── fieldMatch.ts      Step 3.1 "find the coil": field mismatch and the node optimizer
        │   ├── optimize.ts        the small gradient-descent optimizer shown to learners
        │   ├── fourierCurve.ts    DESC FourierXYZCoil evaluation
        │   ├── coilset.ts         symmetry and field-period expansion (as DESC _compute_position); cut-plane crossings;
        │   │                      sweptCoilset (a 2D coil stood up and swept into a coilset, Chapter 1's tokamak), stellaratorFlip (the animated half turn of Step 2.3)
        │   ├── projection.ts      face-on projection onto a coil's best-fit plane
        │   ├── shapeMatch.ts      resampling a closed curve; nodes → Fourier conversion (Step 2.2)
        │   ├── surface.ts         plasma boundary (ConStellaration SurfaceRZFourier): points, outward normals, B·n;
        │   │                      boundaryCentre/boundaryCentreLine (its m = 0 terms: Step 2.3's grey spine, not the magnetic axis)
        │   ├── meanValue.ts       mean value interpolation inside a polygon (Floater 2003)
        │   ├── spanningSurface.ts  Step 2.3's surface across a coil: its plane bent toroidally to follow it (mean value interpolation of the coil's toroidal offsets), points and unit normals
        │   ├── schematicSection.ts  Step 3.3's ILLUSTRATIVE field on a real cross-section: its outward normal, equal arrows tilted
        │   │                      so that arrow · n = the field error (the tilts are random, in the view; not computed from coils)
        │   ├── fourierField.ts    smooth-coil Biot–Savart quadrature (as DESC biot_savart_quad), B·n on a grid
        │   ├── constraints.ts     signed curvature, coil–coil and coil–plasma minimum distances (exact, pruned search)
        │   ├── regcoil.ts         REGCOIL winding surface, current potential Φ and sheet current |K| from exported modes
        │   ├── planarFieldLines.ts  short field-line pieces through a grid on the plane (the field arrows of Step 2.1)
        │   └── vector3.ts, constants.ts
        ├── visualization/     rendering only: colour maps, heatmap image, viewport maths, motion (easing,
        │                      electron placement), FieldPlane2D, FieldThumbnail, CrossSection2D, ElectronFlow, ColorLegend,
        │                      LossPlot, SectionPlot (crossings in an (R, Z) cross-section, optionally a curve coloured point by point and arrows), ProfilePlot (a quantity along a coil, with its limit), CoilViewport3D (Three.js
        │                      0.160.0, lazy: coils, a coloured cut plane (flat, or draped on a curved `grid`), electrons, a vertex-coloured surface, arrows, see-through quads `planes`), stickyColumns (keeps every step's visualisation column in view while its explanation scrolls)
        ├── benchmark/         scoring.ts: CoilStellaration's soft-feasibility scoring, line for line (tested)
        ├── components/        generic UI: chapter navigation, step navigator, next-step button (with an optional `blockedReason`), sliders, equation (KaTeX), code block, operator flow, StepLink (a link to a step in another chapter: App.tsx follows `hashchange`, so links and the browser's back button switch chapter)
        │                      graph, the inverse-problem flow graphs (InverseFlip, InverseLoop: Steps 3.0–3.1), coefficient table, coil sketch, Remember (the one-sentence takeaway)
        ├── data/              exported real data (bundled), DESC fixture, 2D coil targets, the illustrative bean
        ├── experiments/
        │   └── welcome/       "Start here" (lazy, the landing page; chapter 0, id "c0-welcome"): CoilStellaration for ML people;
        │                      welcomeData.ts (its smooth-coiled real example, also Chapter 1's stellarator)
        │   └── biot-savart/   Chapter 2: one component per step (2.1 OpenWireStep, wire then closed coil; 2.2 FourierCoilStep;
        │                      2.3 FourierCoil3DStep), the shared 2D view, the learner's shared coil, the explorer shell (active step
        │                      mirrored in the URL hash, e.g. #fourier-2d; the old #closed-coil opens 2.1 closed)
        │   └── field-accuracy/ Chapter 3 (lazy): the inverse problem (InverseProblemStep, static), a target field (2D, hidden bean
        │                      coil, one optimizer button), boundary and normal, B·n first guess vs refined, with the illustrative
        │                      cross-section of "a good and a bad B·n" (SchematicSectionView.tsx);
        │                      shared data and the display-grid field (accuracyData.ts); step ids start with "c3-"
        │   └── confinement/   Chapter 1 (lazy, one page, id "c1-two-ways"): coil sweeps (illustrative tokamak, real stellarator),
        │                      the design/operation table
        │   └── constraints/   Chapter 4 (lazy): curvature, distances, trade-off; metrics on CoilStellaration's grids
        │                      (constraintData.ts); the 2D intuition sketches (Schematics.tsx); the 4.3 radar chart (MetricRadar.tsx); ids "c4-"
        │   └── regcoil/       Chapter 5 (lazy, 2 steps): what REGCOIL does (winding surface coloured by Φ_sv, pseudo-algorithm),
        │                      sheet → coils (cut lines on the same colours, strengths and limits, QUADCOIL); ids "c5-what", "c5-coils"
        │                      (the old "c5-pros-cons" opens 5.2)
        │   └── desc/          Chapter 6 (lazy): objective and constraints, the recorded run, end vs dataset; ids "c6-"
        │   └── challenge/     Chapter 7 (lazy): task and ONNX contract, scoring, data and tracks, approaches; ids "c7-"
        └── styles/            global.css (data palette, layout), proxima-theme.css (brand)
```

Validation against DESC 0.17.1 itself (`export_desc_fixture.py` → `app/src/data/desc_fixture_<id>.json`, tested in `coilset.test.ts` and `fourierCurve.test.ts`):
- Positions of all 36 coils match DESC to 1e-12 m.
- The field matches DESC's fine-quadrature field to O(1/n²) in the polyline resolution: 1.8e-4 at 256 segments, < 1e-5 at 2048.
- DESC's *default* quadrature grid is about 1.5e-3 off on this coilset. A test records this.

Exported real data (with provenance: dataset, revision, shard, ID, loader reference). Small files are bundled from `app/src/data/` rather than fetched from `app/public/data/`:
- REGCOIL coilset `DPT3MjzMbmJw5VV2mUrWrmQ`, the warm start of CoilStellaration's `examples/run_desc.py`: 6 unique coils, NFP 3, stellarator-symmetric, 21 Fourier coefficients per coordinate, 313 kA per coil. `export_coilset.py` reads it exactly as `data_utils.load_coilset_by_id` does, at the dataset revision CoilStellaration pins, and copies the coefficients unchanged.
- DESC coilset `DaHxuDio4kswuPXTzRn9E97`, the dataset's DESC refinement of that REGCOIL coilset: same layout, 277–293 kA per coil.
- `example_DPT3MjzMbmJw5VV2mUrWrmQ.json` (362 KB, 139 KB gzipped, compact JSON), written by `export_example.py`:
  - `ids`, `results_row`: the row of the `results` table that links everything.
  - `requirements`, `boundary` (`SurfaceRZFourier`: `r_cos`, `z_sin` of shape 5×9, NFP 3): unchanged.
  - `metrics.regcoil`, `metrics.desc`: blobs decoded. The surface and coil grids are replaced by their formulas (`surface_grid`, `coil_eval_grid`), after asserting the formulas reproduce the stored coordinates to 1e-12. `normalized_field_error` is flat in node order; it and `coil_curvatures` are rounded to 7 significant digits. Quadratic fluxes and torsions are omitted (see `provenance.omitted_fields`).
  - Tested in `app/src/physics/realExample.test.ts`. The IDs, requirements, field periods, coil counts and currents are consistent, and the coil lengths computed by `fourierCurve.ts` match CoilStellaration's `coil_lengths` to 1e-6 relative for both coilsets.
- The "Start here" example, also Chapter 1's stellarator (`welcome_Dbo6dqcRFGaTZz64rTo5XCB.json` + DESC coilset `D8NKF9xk7GBJn84mTHs3RxA`, written by `export_welcome.py`): another `results` row (`results/train-part-0.parquet`), chosen because the curated example's refined coils look wiggly. Selection, recorded in the script: rows meeting the relative error thresholds with max normalized field error < 0.05, 3 field periods × 5 coils per half-period (30 coils), sorted by `desc_metrics/coil_integrated_curvatures/max`; the first (9.5 rad, against 13.5 for the curated example; a ring has 2π) was taken after a visual check. Boundary `DHjJJkg4tzaSkLtKy2TKciU` (5×9 modes, R₀ = 1.0 m), fixed- and variable-shape tracks, stratum `tight`. The file holds the boundary and the row's DESC summary metrics, unchanged. `app/src/physics/welcomeExample.test.ts` checks that the app's Biot–Savart reproduces the row's max (1.05%) and mean |B·n|/|B| on the metric grid above.

Chapter navigation lives in `App.tsx` (hash routing, no router library; an empty hash opens the "Start here" page (chapter 0), `#c<n>-…` opens chapter n, other ids are Chapter 2's). Every chapter except 2 is loaded lazily.

Principles:
1. **Input → Function → Output.** Physics functions take plain data and return plain data, for example `biotSavart(filament, current, points) → Vector3[]`. Components hold state, call physics in `useMemo`, and render.
2. **One operator throughout.** The 2D steps call the same 3D Biot–Savart operator and then *check* that the in-plane components vanish, rather than using a separate 2D formula.
3. **Flat typed arrays in hot loops** (`Float64Array` [x, y, z, …]), with an object-based convenience API on top.
4. **Real computation only.** Every coloured pixel comes from the operator. Simplified examples are labelled as such in the UI.

## 3. Scientific correctness risks and mitigations

| Risk | Mitigation |
| --- | --- |
| 1/d singularity at the wire produces Infinity or garbage colours. | On-wire points return NaN. The heatmap masks nodes within 1.5 cm and the legend explains the grey band. The probe reports the distance to the wire. |
| Cancellation in the exact-segment formula near long segments. A naive \|Ri\|+\|Rf\|−L lost up to 5 digits (4e-5 relative error was measured). | Cancellation-free rewrite (see `biotSavart.ts`). Tests cover 1 µm from a 1 m segment and a 20 km wire. |
| Quadrature error near the wire (midpoint rule, and DESC's own quadrature of smooth coils). | Exposed as an option in the UI, with a live error readout against the exact result. A test shows >5% error when d < h and <1e-5 when d ≪ h. |
| An open wire violates current continuity. | Stated explicitly in the UI: it shows the contribution of one piece of a circuit. |
| Sign and orientation conventions (y-down canvas vs y-up world, current direction). | A single `worldToPx` mapping, plus tests for grid row order and the right-hand-rule sign. The drifting electrons are placed from the same point order as the physics and move opposite to I (tested in `visualization.test.ts`; checked in the browser for both signs). |
| Misleading colour scaling (auto-scaling would hide the doubling of I). | Fixed, user-chosen colour limit. Symmetric-log or linear scale with a labelled legend. |
| Presenting toy 2D fields as stellarator fields. | A disclaimer panel in every 2D step. Real data arrives only via the Phase 6 export pipeline. |
| Step 3.3's cross-section field read as computed from the real coils. | Labelled "Illustrative field, not computed from coils" on the figure and under Simplifications; only the boundary section is real. Its arrows are made up (equal length, tilted at random; each arrow's part through the wall equals the field error shown, tested); the plot's two reference lines are the real coilsets' exported largest errors. |
| Step 2.3's grey spine read as the magnetic axis. | Called "the plasma's centre line, the middle of the target boundary's cross-sections"; the code says it is not the magnetic axis. |
| μ0 value. | 4π×10⁻⁷ T·m/A. Its relative difference from CODATA 2018 (used by scipy/DESC) is 5.5e-10, which is negligible here and documented in `constants.ts`. |
