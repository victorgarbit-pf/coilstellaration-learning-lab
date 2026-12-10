# CoilStellaration Learning Lab

An interactive, in-browser companion to [CoilStellaration](https://github.com/proximafusion/coilstellaration). It is for ML and software engineers who want enough intuition about stellarator coil optimization to start building their own models, without first studying plasma physics.

Live: https://victorgarbit-pf.github.io/coilstellaration-learning-lab/ (built from `main` by `.github/workflows/pages.yml`). To run it locally: `cd app && npm install && npm run dev`.

Project documents:
- [`PROJECT.md`](PROJECT.md): mission, audience, principles and visual design. Start here.
- [`docs/learning-journey.md`](docs/learning-journey.md): the chapters, from magnetic confinement to the ML challenge.
- [`docs/implementation-plan.md`](docs/implementation-plan.md): build tasks, phases and rules for coding agents.
- [`docs/architecture.md`](docs/architecture.md): verified facts and the app's structure.

## Status

| Phase | Content | State |
| --- | --- | --- |
| 1 | Biot–Savart numerical engine and validation | ✅ done |
| 2 | Step 2.0: where Biot–Savart is used; Step 2.1: open wire in 2D, interactive B_z heatmap | ✅ done |
| 3 | The inverse problem in 2D, "find the coil" that makes a bean-shaped target field (by hand, then with an optimizer); built as Step 2.2, now Step 3.1 (Phase 12) | ✅ done |
| 4 | Step 2.3: convert your 2.2 coil from nodes to Fourier coefficients (a short bridge), and why Fourier | ✅ done |
| 5 | Step 2.4: your 2.3 coil swept (and turned) into a symmetric 3D coilset, then the real coilset (DESC `FourierXYZCoil` layout, symmetry expansion, tested against DESC) | ✅ done |
| 6 | Curated real CoilStellaration example: boundary, REGCOIL and DESC coilsets, metrics (`scientific-data/export_example.py`) | ✅ done (data and tests; first shown in the app in Phase 7) |
| 7 | Chapter navigation; Chapter 3: magnetic field accuracy (B·n on the plasma boundary, first-guess vs refined coilset), validated against the exported metrics | ✅ done |
| 8 | Chapter 4: engineering constraints (curvature, coil–coil and coil–plasma distances, the trade-off and the benchmark targets), each metric tested against the exported values | ✅ done |
| 9 | Chapter 7: the ML challenge (task and ONNX contract, CoilStellaration's scoring run live on the course's coilsets, data, tracks and strata, approaches) | ✅ done |
| 10 | Chapters 5–6: REGCOIL and DESC, from real exported runs only. Chapter 5 uses CoilStellaration's own REGCOIL run (`scientific-data/export_regcoil.py`: winding surface, current potential for all 9 λ solves, contours, coils matching the dataset to 0.25 µm) | ✅ done. Chapter 6 uses a 40-iteration re-run of CoilStellaration's DESC refinement (`scientific-data/export_desc_history.py`): every accepted optimizer state, metrics matching this app's own to 5 digits |
| 11 | Chapter 1: field lines, tokamak and stellarator, with field lines traced live through the real coils; remaining docs | ✅ done (Chapter 1); docs updated with each phase |
| 12 | Review restructure: a "Start here" page for ML people; Chapter 1 reduced to one page (tokamak vs stellarator sweep, design/operation table); Chapter 2 forward-only ("Coils make fields": 2.1 closes the wire into a coil, 2.2 free play); the inverse "find the coil" challenge moved to Step 3.1; one-sentence "What to remember" everywhere; 2.1 and 2.2 shown only in a tilted 3D view with static arrows through the plane (blue up, red down, size on the colour log scale), current slider inside the plot, colours on a wider log scale | ✅ done |
| 13 | Second review: simpler wording throughout; Step 2.4 builds the real refined coilset 6 → 12 (stellarator symmetry, animated flip) → 36 (field periods), |B_φ| on a log scale; Chapter 3 split into 3.0 (the inverse problem, static) and 3.1 (a target field, one button), 3.4 removed, B·n readouts inside the 3D view; Chapter 4 opens each metric with a 2D sketch (distances purple/orange), no scaling slider, a radar chart in 4.3; Chapter 5 cut to 3 steps (what REGCOIL does, as a pseudo-algorithm; sheet to coils; strengths and limits); Chapter 6.2 curves beside the 3D view; the minor radius typeset $a$, lengths "normalized" | ✅ done |
| 14 | Third review: text left, visualisation right on every page; shorter Chapter 0 and 3 text; the Biot–Savart formula in 2.0; Step 2.4 builds 6 → 12 → 24 → 36 and counts the 270 shape degrees of freedom; Chapter 3's loop graph shows its field and the target field both feeding the mismatch, the hidden coil no longer revealed, 3.2 reduced to "B·n measures the match"; 4.2 table green/red; 4.3 plays itself, with much less text; "Start here" shows a calmer real example (30 smooth coils, `export_welcome.py`), also used as Chapter 1's stellarator | ✅ done |
| 15 | Fourth review: Step 2.0 compares field strengths (crane 1 T, MRI up to 3 T, stellarator reactor up to 10 T); Chapter 5 shows REGCOIL's continuous current first (the winding surface coloured by the current potential, red–blue, framed as a human-built surrogate model), then the cutting on the same colours; the strengths/limits step folded into 5.2, with coil complexity as the main weakness and QUADCOIL as a further development | ✅ done |
| 16 | External review of Chapters 2–4: 2.1 and 2.2 merged (the wire must be closed into a coil before moving on; ids kept, steps renumbered 2.0–2.3); the Fourier step's nodes draggable and "Smooth out" disabled until the coil is reshaped; a narrower colour range so the field inside a coil shows its shape; 2.3 draws the plasma's centre line, the symmetry plane and half-turn line, and the turning axis, with a "Two symmetries" section; 3.1's optimizer slowed to about 6 s; 3.2's boundary-data card removed; 3.3 explains B·n with an illustrative cross-section (equal arrows tilted through the real boundary, turned along it on click while a plot shows the field error fall) and drops its unrolled map; 4.3 writes the problem as min … s.t. … and says where constraints can go | ✅ done |

Phase order and rationale: [`docs/implementation-plan.md`](docs/implementation-plan.md) §4.

## Run it

Requires Node ≥ 18.

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm test           # numerical unit tests (Vitest)
npm run build      # static site in app/dist, no backend needed
```

If `npm run dev` fails with `ENOSPC: System limit for number of file watchers reached`, either raise `fs.inotify.max_user_watches` or use `npm run build && npm run preview`.

## Docs

- [`docs/architecture.md`](docs/architecture.md): what was verified in CoilStellaration/DESC, the code structure, and scientific risks.
- [`docs/biot-savart.md`](docs/biot-savart.md): solver approximations, numerical stability, validation table.
