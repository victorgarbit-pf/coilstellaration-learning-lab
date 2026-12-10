/**
 * The illustrative cross-section of Step 3.3: the section is the real boundary, its normal is
 * outward and unit, and each arrow's part through the wall is exactly the field error asked for.
 */
import { describe, expect, it } from "vitest";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { SectionCurve, sectionFromBoundary, sectionNormal, sectionPoint, sectionTangent, wallArrow } from "./schematicSection";
import { BoundaryData, surfacePoint } from "./surface";

const b = example.boundary as BoundaryData;
const real = sectionFromBoundary(b);
const half = sectionFromBoundary(b, true);
const thetas = Array.from({ length: 96 }, (_, k) => (2 * Math.PI * k) / 96);
const circle: SectionCurve = { rc: [1, 0.2], zs: [0, 0.2] };
const dot = (a: [number, number], c: [number, number]) => a[0] * c[0] + a[1] * c[1];

describe("illustrative cross-section", () => {
  it("the real sections are the boundary at φ = 0 and φ = π/NFP", () => {
    for (const t of [0, 0.7, 2, 4.4]) {
      for (const [sec, phi] of [[real, 0], [half, Math.PI / b.n_field_periods]] as const) {
        const p = surfacePoint(b, t, phi).position;
        const [R, Z] = sectionPoint(sec, t);
        expect(R).toBeCloseTo(Math.hypot(p.x, p.y), 12);
        expect(Z).toBeCloseTo(p.z, 12);
      }
    }
  });

  it("the normal is a unit vector, perpendicular to the section and pointing out", () => {
    for (const sec of [real, half]) {
      for (const t of thetas) {
        const n = sectionNormal(sec, t);
        expect(Math.hypot(...n)).toBeCloseTo(1, 12);
        expect(dot(n, sectionTangent(sec, t))).toBeCloseTo(0, 12);
        // Stepping out along n leaves the (star-shaped) section: farther from its centre.
        const [R, Z] = sectionPoint(sec, t);
        expect(Math.hypot(R + 0.01 * n[0] - sec.rc[0], Z + 0.01 * n[1])).toBeGreaterThan(Math.hypot(R - sec.rc[0], Z));
      }
    }
    // A circle's outward normal is radial.
    const n = sectionNormal(circle, 0.9);
    expect(n[0]).toBeCloseTo(Math.cos(0.9), 12);
    expect(n[1]).toBeCloseTo(Math.sin(0.9), 12);
  });

  it("an arrow's part through the wall is the field error asked for, and its length is 1", () => {
    for (const t of thetas) {
      for (const e of [-0.3, -0.05, 0, 0.12, 0.3]) {
        const a = wallArrow(half, t, e);
        expect(Math.hypot(...a.dir)).toBeCloseTo(1, 12);
        expect(dot(a.dir, a.normal)).toBeCloseTo(e, 12);
        expect(a.through).toBe(e);
      }
      // No error: the arrow runs along the wall.
      const along = wallArrow(half, t, 0).dir;
      const tan = sectionTangent(half, t);
      expect(Math.abs(dot(along, tan)) / Math.hypot(...tan)).toBeCloseTo(1, 12);
    }
  });
});
