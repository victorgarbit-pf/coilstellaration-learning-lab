/**
 * Short field-line pieces for the 3D view of Step 2.1, checked against the circular
 * loop's analytic field and its flux function.
 */
import { describe, expect, it } from "vitest";
import { circularLoopField, ellipticKE } from "./analytic";
import { MU0 } from "./constants";
import { fieldLineSegment, planeGrid } from "./planarFieldLines";
import { Vector3, vec3 } from "./vector3";

const I = 500, R = 0.5;

/** The analytic field of a circular loop of radius R, current I, in Cartesian components. */
const loopField = (p: Vector3): Vector3 => {
  const rho = Math.hypot(p.x, p.y);
  const { Brho, Bz } = circularLoopField(I, R, rho, p.z);
  return rho === 0 ? vec3(0, 0, Bz) : vec3((Brho * p.x) / rho, (Brho * p.y) / rho, Bz);
};

/**
 * Flux function ψ = ρ A_φ of the circular loop (Jackson §5.5): constant along every field line.
 * A_φ = μ0 I / (π k) · √(R/ρ) · [(1 − k²/2) K(k²) − E(k²)], k² = 4Rρ / ((R + ρ)² + z²).
 */
const psi = (p: Vector3): number => {
  const rho = Math.hypot(p.x, p.y);
  const k2 = (4 * R * rho) / ((R + rho) ** 2 + p.z ** 2);
  const { K, E } = ellipticKE(k2);
  const k = Math.sqrt(k2);
  return rho * ((MU0 * I) / (Math.PI * k)) * Math.sqrt(R / rho) * ((1 - k2 / 2) * K - E);
};


describe("fieldLineSegment", () => {
  it("is a piece of a true field line of the circular loop, centred on its point, running along B", () => {
    const p = vec3(0.2 * Math.cos(1.1), 0.2 * Math.sin(1.1), 0);
    const seg = fieldLineSegment(loopField, p, 0.12, 0.01);
    expect(seg).toHaveLength(25);
    expect(seg[12]).toEqual(p);
    const psi0 = psi(p);
    for (const q of seg) expect(Math.abs(psi(q) - psi0) / Math.abs(psi0)).toBeLessThan(1e-6);
    // Inside the loop B_z > 0: the segment goes from below the plane to above it.
    expect(seg[0].z).toBeLessThan(0);
    expect(seg[24].z).toBeGreaterThan(0);
    let len = 0;
    for (let k = 0; k + 1 < seg.length; k++) len += Math.hypot(seg[k + 1].x - seg[k].x, seg[k + 1].y - seg[k].y, seg[k + 1].z - seg[k].z);
    expect(len).toBeCloseTo(0.24, 4); // chords: a little shorter than the arc
  });
});

describe("planeGrid", () => {
  it("covers the square and leaves out points too close to the wire", () => {
    const all = planeGrid(1, 11, () => 1, 0.05);
    expect(all).toHaveLength(121);
    expect(all[0]).toEqual(vec3(-1, -1, 0));
    const some = planeGrid(1, 11, (p) => Math.abs(p.y), 0.05); // a wire along y = 0
    expect(some).toHaveLength(110);
  });
});
