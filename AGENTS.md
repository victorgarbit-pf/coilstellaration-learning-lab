# Notes for coding agents

Read these before changing anything:
- `PROJECT.md`: mission, audience, principles, visual design. The central reference.
- `docs/learning-journey.md`: the chapters we teach.
- `docs/implementation-plan.md`: build tasks, phases, agent behaviour.
- `docs/architecture.md`: verified facts and the app's actual structure.

Rules:
- Work phase by phase (`docs/implementation-plan.md` §4). Don't start a phase before the previous one passes `npm test`, `npm run typecheck`, `npm run build`, and a visual check.
- Physics lives in `app/src/physics/`. Keep it pure (no React/DOM) and cover every numerical function with tests against analytic results where they exist.
- Never invent physics, benchmark metrics, APIs, or numerical results. Facts about CoilStellaration/DESC must cite a source file. Record anything you could not verify under "Not yet verified" in `docs/architecture.md`.
- Never present synthetic geometry as CoilStellaration data. Real data must come from export scripts with recorded provenance (Phase 6).
- Palette: blue = magnetic field, green = coils, yellow = current, grey = reference, red = errors. Exceptions, as the user asked: the signed-field heatmap is red/blue (red = B_z < 0, into the screen), and so are the field arrows of Step 2.1 (red = pointing down through the plane); Chapter 1's tokamak/stellarator table is green (advantage) / red (difficulty); Chapter 5's current potential Φ_sv is red/blue; in Chapter 4 the coil-to-plasma distance is purple and the coil-to-coil distance orange (red still marks a missed target), and the metric table marks a met target green, a missed one red. Targets (shapes or fields to reproduce) are near-black and dashed.
- Brand styling lives in `app/src/styles/proxima-theme.css`; it never changes data colours.
- Update `README.md` status and the relevant `docs/` page at the end of each phase.
