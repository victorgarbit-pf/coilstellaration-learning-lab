/** The "close the wire" animation of Step 2.1: bending keeps the wire's length and closes it into a circle. */
import { describe, expect, it } from "vitest";
import { bentWire, ellipseVertices, filamentLength, signedAreaXY } from "./filament";

const L = 1.5, SEG = 8;

describe("bentWire", () => {
  it("is the straight wire at t = 0", () => {
    const p = bentWire(L, SEG, 0);
    p.forEach((v, k) => {
      expect(v.x).toBeCloseTo(-L / 2 + (k * L) / SEG, 12);
      expect(v.y).toBeCloseTo(0, 12);
    });
  });

  it("keeps the arc length while it bends (vertices on the arc, equal arc steps)", () => {
    for (const t of [0.1, 0.4, 0.75, 1]) {
      const p = bentWire(L, 2000, t);
      expect(filamentLength({ points: p, closed: false })).toBeCloseTo(L, 5);
    }
  });

  it("is continuous at t → 0", () => {
    const a = bentWire(L, SEG, 0), b = bentWire(L, SEG, 1e-7);
    a.forEach((v, k) => {
      expect(b[k].x).toBeCloseTo(v.x, 6);
      expect(b[k].y).toBeCloseTo(v.y, 6);
    });
  });

  it("closes at t = 1 into a counter-clockwise circle of radius L/2π centred on the origin", () => {
    const p = bentWire(L, SEG, 1);
    const r = L / (2 * Math.PI);
    expect(p[SEG].x).toBeCloseTo(p[0].x, 12);
    expect(p[SEG].y).toBeCloseTo(p[0].y, 12);
    for (const v of p) expect(Math.hypot(v.x, v.y)).toBeCloseTo(r, 12);
    expect(signedAreaXY(p.slice(0, SEG))).toBeGreaterThan(0);
  });

  it("at t = 1, the 8 closed vertices are the same set as Step 2.1's starting circle, scaled", () => {
    const p = bentWire(L, SEG, 1).slice(0, SEG);
    const r = L / (2 * Math.PI);
    const circle = ellipseVertices(r, r, SEG);
    // The wire closes at the top (angle π/2): the circle's vertex 2.
    p.forEach((v, k) => {
      const c = circle[(k + SEG / 4) % SEG];
      expect(v.x).toBeCloseTo(c.x, 12);
      expect(v.y).toBeCloseTo(c.y, 12);
    });
  });
});
