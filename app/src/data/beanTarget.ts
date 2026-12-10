/**
 * The hidden coil of Step 3.1: an illustrative bean shape, NOT CoilStellaration data.
 *
 * Modelled on the textbook "bean" plasma cross-section of a stellarator at φ = 0 (as in
 * W7-X-type configurations): taller than wide, with a dent on the side facing the torus axis
 * (−x here; x plays the role of R in Step 2.3). The exported CoilStellaration boundary is not
 * used: its φ = 0 cross-section is D-shaped, not a bean, and the real coils are all nearly
 * convex (convexity ≥ 0.988).
 *
 * An exact Fourier curve with N = 3, in DESC layout [sin 3s, sin 2s, sin s, const, cos s,
 * cos 2s, cos 3s]: x(s) = −0.06 + 0.40 cos s + 0.14 cos 2s − 0.04 cos 3s, y(s) = 0.60 sin s.
 * The cos 2s term pulls the top and bottom toward −x and pushes the middle of that side in (the
 * dent); the cos 3s term rounds the +x side.
 * Up-down symmetric, counter-clockwise (with I > 0 its field inside points out of the screen).
 * 8 nodes can reproduce its field: the optimizer reaches < 1% from the starting circle
 * (fieldMatch.test.ts).
 */
export const BEAN_FOURIER = {
  u: [0, 0, 0, -0.06, 0.4, 0.14, -0.04],
  v: [0, 0, 0.6, 0, 0, 0, 0],
};
export const BEAN_N = 3;
