/** Mean value interpolation (Step 2.3's surface across a coil): exact on linear data and on the boundary. */
import { describe, expect, it } from "vitest";
import { meanValueInterpolate } from "./meanValue";

// A convex and a non-convex (bean-like) polygon.
const convex: [number, number][] = Array.from({ length: 40 }, (_, k) => {
  const t = (2 * Math.PI * k) / 40;
  return [1 + 0.3 * Math.cos(t), 0.5 * Math.sin(t)];
});
const bean: [number, number][] = Array.from({ length: 60 }, (_, k) => {
  const t = (2 * Math.PI * k) / 60;
  return [0.4 * Math.cos(t) + 0.14 * Math.cos(2 * t), 0.6 * Math.sin(t)];
});
const inside = [[1, 0], [1.1, 0.2], [0.8, -0.3], [1.25, 0.05]] as const;
const insideBean = [[0.05, 0], [0.2, 0.3], [-0.1, -0.4]] as const;

describe("mean value interpolation", () => {
  it("reproduces constants and linear functions exactly, convex or not", () => {
    const f = (x: number, y: number) => 0.3 - 2 * x + 0.7 * y;
    for (const [poly, pts] of [[convex, inside], [bean, insideBean]] as const) {
      const vals = poly.map(([x, y]) => f(x, y));
      for (const p of pts) {
        expect(meanValueInterpolate(poly, poly.map(() => 4.2), p)).toBeCloseTo(4.2, 12);
        expect(meanValueInterpolate(poly, vals, p)).toBeCloseTo(f(p[0], p[1]), 12);
      }
    }
  });

  it("takes the boundary values on the polygon, and tends to them next to it", () => {
    const vals = convex.map((_, i) => Math.sin(i));
    expect(meanValueInterpolate(convex, vals, convex[7])).toBe(vals[7]);
    const mid: [number, number] = [(convex[3][0] + convex[4][0]) / 2, (convex[3][1] + convex[4][1]) / 2];
    expect(meanValueInterpolate(convex, vals, mid)).toBeCloseTo((vals[3] + vals[4]) / 2, 12);
    // A point just inside, next to vertex 10.
    const c = convex[10];
    const near: [number, number] = [1 + 0.9999 * (c[0] - 1), 0.9999 * c[1]];
    expect(meanValueInterpolate(convex, vals, near)).toBeCloseTo(vals[10], 2);
  });

  it("stays within the range of the boundary values inside a convex polygon", () => {
    const vals = convex.map((_, i) => Math.cos(3 * i));
    for (const p of inside) {
      const v = meanValueInterpolate(convex, vals, p);
      expect(v).toBeLessThanOrEqual(Math.max(...vals));
      expect(v).toBeGreaterThanOrEqual(Math.min(...vals));
    }
  });
});
