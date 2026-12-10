import { describe, expect, it } from "vitest";
import { ColorScale, denormalize, divergingColor, normalize } from "./colormap";
import { niceTicks, pxToWorld, worldToPx, Viewport } from "./viewport";
import { marchingSquares } from "./contours";
import { easeArrayStep, easeStep, pointsAlongPolyline } from "./motion";

describe("easeArrayStep", () => {
  it("eases finite entries, snaps non-finite ones, and reports arrival", () => {
    const shown = new Float64Array([1, NaN, 2]);
    const target = new Float64Array([0, 5, NaN]);
    expect(easeArrayStep(shown, target, 0.2, 0.2, 1e-6)).toBe(false);
    expect(shown[0]).toBeCloseTo(Math.exp(-1), 12);
    expect(shown[1]).toBe(5);
    expect(shown[2]).toBeNaN();
    for (let k = 0; k < 100; k++) easeArrayStep(shown, target, 0.2, 0.2, 1e-6);
    expect(easeArrayStep(shown, target, 0.2, 0.2, 1e-6)).toBe(true);
    expect(shown[0]).toBe(0); // set exactly equal on arrival
  });
});

describe("easeStep", () => {
  it("closes the gap by 1/e per time constant, independent of frame rate", () => {
    expect(easeStep(1, 0, 0.2, 0.2)).toBeCloseTo(Math.exp(-1), 12);
    let x = 1;
    for (let k = 0; k < 10; k++) x = easeStep(x, 0, 0.02, 0.2);
    expect(x).toBeCloseTo(Math.exp(-1), 12);
  });
  it("snaps when tau is 0 and holds when dt is 0", () => {
    expect(easeStep(3, 5, 0.01, 0)).toBe(5);
    expect(easeStep(3, 5, 0, 0.2)).toBe(3);
  });
});

describe("pointsAlongPolyline", () => {
  const line: [number, number][] = [[0, 0], [100, 0]];
  it("spaces points evenly along an open line and shifts them with the offset", () => {
    expect(pointsAlongPolyline(line, false, 0, 25)).toEqual([[0, 0], [25, 0], [50, 0], [75, 0]]);
    expect(pointsAlongPolyline(line, false, 10, 25).map((p) => p[0])).toEqual([10, 35, 60, 85]);
    // A negative offset moves them the other way (toward the first vertex).
    expect(pointsAlongPolyline(line, false, -10, 25).map((p) => p[0])).toEqual([15, 40, 65, 90]);
  });
  it("crosses vertices onto the next segment", () => {
    const bent: [number, number][] = [[0, 0], [10, 0], [10, 10]];
    expect(pointsAlongPolyline(bent, false, 0, 15)).toEqual([[0, 0], [10, 5]]);
  });
  it("fits a whole number of points around a closed loop", () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const p = pointsAlongPolyline(square, true, 0, 9); // perimeter 40 → 4 points, spacing 10
    expect(p).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
  });
});

describe("marchingSquares", () => {
  it("traces a circle of the expected radius", () => {
    const n = 101;
    const vals = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) vals[j * n + i] = Math.hypot(i - 50, j - 50);
    const segs = marchingSquares(vals, n, n, 30);
    expect(segs.length).toBeGreaterThan(100);
    for (const [i0, j0, i1, j1] of segs) {
      expect(Math.abs(Math.hypot(i0 - 50, j0 - 50) - 30)).toBeLessThan(0.02);
      expect(Math.abs(Math.hypot(i1 - 50, j1 - 50) - 30)).toBeLessThan(0.02);
    }
  });

  it("skips cells with non-finite corners", () => {
    const vals = new Float64Array([0, 1, NaN, 0, 1, 1, 0, 1, 1]);
    const segs = marchingSquares(vals, 3, 3, 0.5);
    // Only the two cells without the NaN corner (left column) produce segments.
    for (const s of segs) expect(Math.max(s[0], s[2])).toBeLessThanOrEqual(1);
    expect(segs.length).toBe(2);
  });
});

describe("colour normalisation", () => {
  const scales: ColorScale[] = [
    { mode: "linear", vMax: 2e-3, linThreshold: 0 },
    { mode: "symlog", vMax: 2e-3, linThreshold: 2e-5 },
  ];

  it("is odd, monotonic, and saturates at ±vMax", () => {
    for (const s of scales) {
      expect(normalize(0, s)).toBe(0);
      expect(normalize(s.vMax, s)).toBeCloseTo(1, 12);
      expect(normalize(-10 * s.vMax, s)).toBe(-1);
      let prev = -Infinity;
      for (let v = -3e-3; v <= 3e-3; v += 1e-5) {
        const t = normalize(v, s);
        expect(t).toBeGreaterThanOrEqual(prev);
        expect(normalize(-v, s)).toBeCloseTo(-t, 12);
        prev = t;
      }
    }
  });

  it("denormalize inverts normalize inside the range", () => {
    for (const s of scales) {
      for (const v of [-1.5e-3, -1e-5, 3e-7, 4e-4]) {
        expect(denormalize(normalize(v, s), s)).toBeCloseTo(v, 15);
      }
    }
  });

  it("maps NaN to NaN so masked pixels are never coloured as data", () => {
    expect(Number.isNaN(normalize(NaN, scales[0]))).toBe(true);
  });

  it("uses blue for positive and red for negative values", () => {
    const [r1, , b1] = divergingColor(0.8);
    const [r2, , b2] = divergingColor(-0.8);
    expect(b1).toBeGreaterThan(r1);
    expect(r2).toBeGreaterThan(b2);
  });
});

describe("viewport", () => {
  const v: Viewport = { left: 40, top: 10, width: 400, height: 400, xMin: -1, xMax: 1, yMin: -1, yMax: 1 };

  it("puts +y at the top of the screen and round-trips", () => {
    expect(worldToPx(v, -1, 1)).toEqual([40, 10]);
    expect(worldToPx(v, 1, -1)).toEqual([440, 410]);
    const [x, y] = pxToWorld(v, ...worldToPx(v, 0.3, -0.7));
    expect(x).toBeCloseTo(0.3, 12);
    expect(y).toBeCloseTo(-0.7, 12);
  });

  it("produces nice ticks", () => {
    expect(niceTicks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
});

