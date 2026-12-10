# Project: CoilStellaration Learning Lab

This is the central reference for the project: what it is for, who it is for, and the principles every part of it follows. It changes rarely.

Two companion documents hold the rest:

| Document | Contents |
| --- | --- |
| [`docs/learning-journey.md`](docs/learning-journey.md) | What we teach: the seven chapters, in order. |
| [`docs/implementation-plan.md`](docs/implementation-plan.md) | How we build it: first task, data integration, repository layout, phases, rules for coding agents. |

Verified facts about CoilStellaration, DESC and REGCOIL, and the app's actual structure, are in [`docs/architecture.md`](docs/architecture.md).

## 1. Mission

Build an open-source educational companion repository to [CoilStellaration](https://github.com/proximafusion/coilstellaration).

The goal is to help machine learning engineers and software engineers develop an intuition for stellarator coil optimization, without requiring prior knowledge of plasma physics.

The project is intended to be endorsed by the creator of CoilStellaration and linked from the official repository.

**The central objective:**

Take someone who knows machine learning, numerical optimization and software engineering, but knows almost nothing about stellarators, and help them understand the CoilStellaration problem well enough to start developing their own ML approaches.

This is not a plasma physics textbook, a fusion introduction or a general scientific computing course.

Everything should be organized around understanding the coil generation problem.

## 2. Target audience

The audience consists primarily of:
- ML engineers and researchers.
- Software engineers.
- Researchers working on generative models.
- People familiar with neural networks, optimization, Fourier representations, numerical methods and Python.

Assume they understand:
- Functions and computational graphs.
- Input/output abstractions.
- Numerical optimization.
- Regularization.
- Fourier series and Fourier coefficients.
- Differentiable programming.
- Neural networks and supervised learning.

Do NOT assume they understand:
- Magnetic confinement.
- Tokamaks and stellarators.
- Magnetic field topology.
- Magnetic flux surfaces.
- Stellarator coil geometry.
- REGCOIL.
- DESC.

Explain physics through computational concepts whenever possible.

For example, introduce Biot–Savart as a deterministic forward operator:

```python
B = biot_savart(
    coils=coil_geometry,
    currents=currents,
    points=evaluation_points,
)
```

Use the recurring structure:

**Input → Function → Output**

This should become the pedagogical backbone of the entire project.

## 3. Relationship with existing projects

The main reference repositories are:

- CoilStellaration: https://github.com/proximafusion/coilstellaration
- ConStellaration: https://github.com/proximafusion/constellaration
- REGCOIL: https://github.com/landreman/regcoil
- DESC: https://github.com/PlasmaControl/DESC

CoilStellaration is the central subject.

ConStellaration is relevant as upstream context because it provides plasma boundaries, equilibria and associated metrics.

However, do NOT present ConStellaration as an equally important project or a prerequisite for participating in CoilStellaration.

People should be able to complete the learning material without learning the ConStellaration optimization framework.

Mention it only when necessary to explain where target plasma boundaries and equilibria originate.

Do not duplicate implementations from the existing repositories. Instead, explain their functionality and link to the relevant source code.

## 4. Product vision

Build an interactive scientific learning environment.

It should feel like a collection of interactive scientific explanations rather than:
- A slide deck.
- A conventional textbook.
- A collection of static diagrams.
- A generic educational website.
- A programming tutorial.

The experience should be self-contained and accessible directly in a browser.

The user should not need to install Python, JAX, DESC or REGCOIL to explore the introductory visualizations.

Real numerical computations should be used whenever practical.

Simplified demonstrations are acceptable, but must be clearly identified as simplified examples.

Never present synthetic geometry or fabricated numerical results as actual CoilStellaration data.

## 5. Visual design system

### Overall aesthetic

Use a minimal scientific aesthetic.

References:
- Distill.pub interactive scientific articles.
- Scientific visualization software.
- Clean technical documentation.
- Modern research publications.

### Layout

Use a split layout as the default:

- Explanatory material and its controls on the left (easier to read).
- Large interactive visualization on the right (to play with).

On smaller screens, stack the sections vertically.

### Colors

Use a restrained scientific palette:

- Blue: magnetic fields.
- Green: coil geometry (dark green #1a7334, so yellow reads on it).
- Yellow: currents (electrons drifting along the coils); a darker yellow for borders and text on white.
- Grey: reference geometry and secondary information.
- Red: errors and constraint violations.
- Near-black, dashed: target shapes and target fields a coil must reproduce (exercises), as a reference.

One exception: the signed-field heatmap uses a red/blue diverging map (red = B_z < 0, into the screen; blue = out of the screen), because a signed quantity needs two hues.

Brand styling (fonts, text colour, card style) lives in `app/src/styles/proxima-theme.css` and never changes these data colours.

Use a white or very light grey background.

Avoid excessive gradients, decorative effects, dark futuristic interfaces and unnecessary animations.

### Interactions

Prefer direct manipulation:
- Sliders.
- Draggable geometry control points.
- Selectable objects.
- Toggleable visualization layers.
- Interactive 3D rotation and zoom.
- Immediate numerical updates.

Avoid unnecessary gamification, mandatory quizzes and excessive explanatory popups.

### Mathematics and code

Expose mathematical equations alongside visualizations.

Use Python-style pseudocode to explain the computational operations.

Assume Fourier mathematics is already familiar to the audience. Explain how the actual CoilStellaration parameterization is used, rather than teaching Fourier series from scratch.

## 6. Definition of success

The Learning Lab is successful if a software engineer with no stellarator background can:

- Understand how current-carrying coils generate magnetic fields.
- Understand how coils are represented numerically.
- Understand why magnetic field accuracy matters.
- Understand the purpose of REGCOIL.
- Understand the purpose of DESC.
- Understand the engineering constraints.
- Understand what the CoilStellaration model is expected to predict.
- Start experimenting with the official benchmark independently.

**The guiding principle: teach the minimum physics needed to make better ML researchers.**
