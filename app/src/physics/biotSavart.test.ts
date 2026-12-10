import { describe, expect, it } from "vitest";
import {
  circularLoopField,
  circularLoopOnAxisBz,
  ellipticKE,
  finiteSegmentField,
  infiniteWireFieldMagnitude,
  regularPolygonCenterBz,
} from "./analytic";
import { biotSavart, biotSavartFlat, biotSavartSum } from "./biotSavart";
import { Filament } from "./filament";
import { planarFieldOnGrid } from "./planarField";
import { Vector3, norm, sub, vec3 } from "./vector3";

const relErr = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const vecRelErr = (a: Vector3, b: Vector3) => norm(sub(a, b)) / norm(b);

/** Regular polygon approximating a circle of radius R in the plane z = z0, CCW seen from +z. */
function polygonLoop(R: number, n: number, z0 = 0): Filament {
  const points: Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n;
    points.push(vec3(R * Math.cos(t), R * Math.sin(t), z0));
  }
  return { points, closed: true };
}

/** Deterministic pseudo-random numbers (mulberry32) so tests are reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("analytic reference implementations", () => {
  it("elliptic integrals match tabulated values", () => {
    expect(ellipticKE(0).K).toBeCloseTo(Math.PI / 2, 15);
    expect(ellipticKE(0).E).toBeCloseTo(Math.PI / 2, 15);
    // Reference values cross-checked by trapezoid quadrature of the defining integrals;
    // tolerance 2e-13 allows for rounding accumulated in the AGM series for E.
    expect(relErr(ellipticKE(0.5).K, 1.8540746773013719)).toBeLessThan(2e-13);
    expect(relErr(ellipticKE(0.5).E, 1.3506438810476755)).toBeLessThan(2e-13);
    expect(relErr(ellipticKE(0.99).K, 3.6956373629898747)).toBeLessThan(1e-13);
    expect(relErr(ellipticKE(0.99).E, 1.0159935450252240)).toBeLessThan(1e-13);
  });

  it("off-axis loop formula reduces to the on-axis formula at rho = 0", () => {
    for (const z of [0, 0.3, -1.7]) {
      const { Bz, Brho } = circularLoopField(100, 0.5, 0, z);
      expect(relErr(Bz, circularLoopOnAxisBz(100, 0.5, z))).toBeLessThan(1e-14);
      expect(Brho).toBe(0);
    }
  });
});

describe("biotSavart: straight wires", () => {
  it("a very long straight wire reproduces μ0 I / (2π ρ) with the right-hand-rule direction", () => {
    // Current along +x, point at +y: B = (μ0 I / 2πρ) ẑ.
    const I = 250;
    const rho = 0.1;
    const wire: Filament = { points: [vec3(-1e4, 0, 0), vec3(1e4, 0, 0)], closed: false };
    const [B] = biotSavart(wire, I, [vec3(0, rho, 0)]);
    expect(Math.abs(B.x)).toBeLessThan(1e-20);
    expect(Math.abs(B.y)).toBeLessThan(1e-20);
    expect(B.z).toBeGreaterThan(0);
    // finite length L=2e4 → relative deficit ≈ ρ²/(2(L/2)²) = 5e-11
    expect(relErr(B.z, infiniteWireFieldMagnitude(I, rho))).toBeLessThan(1e-9);
  });

  it("matches the independent angle formula for a finite segment at random points", () => {
    const r = rng(1);
    for (let trial = 0; trial < 200; trial++) {
      const a = vec3(r() - 0.5, r() - 0.5, r() - 0.5);
      const b = vec3(r() - 0.5, r() - 0.5, r() - 0.5);
      const p = vec3(2 * r() - 1, 2 * r() - 1, 2 * r() - 1);
      const I = 1000 * (r() - 0.5);
      const [B] = biotSavart({ points: [a, b], closed: false }, I, [p]);
      const ref = finiteSegmentField(a, b, I, p);
      expect(vecRelErr(B, ref)).toBeLessThan(1e-11);
    }
  });

  it("stays accurate very close to (but not on) a segment", () => {
    const a = vec3(-0.5, 0, 0);
    const b = vec3(0.5, 0, 0);
    for (const rho of [1e-2, 1e-4, 1e-6]) {
      const p = vec3(0.123, rho, 0);
      const [B] = biotSavart({ points: [a, b], closed: false }, 1, [p]);
      expect(vecRelErr(B, finiteSegmentField(a, b, 1, p))).toBeLessThan(1e-8);
    }
  });

  it("gives zero field on the line extension of a segment", () => {
    const [B] = biotSavart({ points: [vec3(0, 0, 0), vec3(1, 0, 0)], closed: false }, 10, [vec3(2, 0, 0)]);
    expect(norm(B)).toBe(0);
  });

  it("returns NaN (not Infinity) on the wire and inside minDistance", () => {
    const wire: Filament = { points: [vec3(0, 0, 0), vec3(1, 0, 0), vec3(1, 1, 0)], closed: false };
    const pts = [vec3(0.5, 0, 0), vec3(1, 0, 0), vec3(0, 0, 0), vec3(0.5, 0.005, 0), vec3(0.5, 0.5, 0)];
    const B = biotSavart(wire, 1, pts, { minDistance: 0.01 });
    for (let i = 0; i < 4; i++) expect(Number.isNaN(B[i].z)).toBe(true);
    expect(Number.isFinite(B[4].z)).toBe(true);
    // Without minDistance, only on-wire points are NaN.
    const B0 = biotSavart(wire, 1, pts);
    expect(Number.isNaN(B0[0].z)).toBe(true);
    expect(Number.isFinite(B0[3].z)).toBe(true);
  });
});

describe("biotSavart: circular loop", () => {
  it("field at the centre of a regular N-gon is exact to rounding", () => {
    for (const n of [3, 4, 7, 64, 1000]) {
      const [B] = biotSavart(polygonLoop(0.7, n), 42, [vec3(0, 0, 0)]);
      expect(relErr(B.z, regularPolygonCenterBz(42, 0.7, n))).toBeLessThan(1e-12);
    }
  });

  it("converges to the circular-loop on-axis field at second order in 1/N", () => {
    const I = 100, R = 0.5, z = 0.3;
    const ref = circularLoopOnAxisBz(I, R, z);
    const err = (n: number) => relErr(biotSavart(polygonLoop(R, n), I, [vec3(0, 0, z)])[0].z, ref);
    const e1 = err(100);
    const e2 = err(200);
    expect(e2).toBeLessThan(1e-4);
    const order = Math.log2(e1 / e2);
    expect(order).toBeGreaterThan(1.9);
    expect(order).toBeLessThan(2.1);
  });

  it("matches the elliptic-integral solution off axis, including in the plane of the loop", () => {
    const I = 100, R = 0.5;
    const loop = polygonLoop(R, 4000);
    const r = rng(7);
    for (let trial = 0; trial < 50; trial++) {
      const phi = 2 * Math.PI * r();
      // Avoid a thin shell around the wire where the polygon/circle difference dominates.
      let rho = 1.5 * r();
      if (Math.abs(rho - R) < 0.05) rho += 0.1;
      const z = trial % 5 === 0 ? 0 : 2 * r() - 1;
      const p = vec3(rho * Math.cos(phi), rho * Math.sin(phi), z);
      const [B] = biotSavart(loop, I, [p]);
      const { Brho, Bz } = circularLoopField(I, R, rho, z);
      const ref = vec3(Brho * Math.cos(phi), Brho * Math.sin(phi), Bz);
      expect(vecRelErr(B, ref)).toBeLessThan(1e-5);
    }
  });

  it("is numerically divergence-free and curl-free away from the wire", () => {
    const loop = polygonLoop(0.5, 256);
    const h = 1e-4;
    const p = vec3(0.21, -0.13, 0.17);
    const at = (dx: number, dy: number, dz: number) =>
      biotSavart(loop, 1000, [vec3(p.x + dx, p.y + dy, p.z + dz)])[0];
    const dBdx = sub(at(h, 0, 0), at(-h, 0, 0));
    const dBdy = sub(at(0, h, 0), at(0, -h, 0));
    const dBdz = sub(at(0, 0, h), at(0, 0, -h));
    const scaleB = norm(at(0, 0, 0)) / 0.1; // typical gradient magnitude
    const div = (dBdx.x + dBdy.y + dBdz.z) / (2 * h);
    const curl = vec3(dBdy.z - dBdz.y, dBdz.x - dBdx.z, dBdx.y - dBdy.x);
    expect(Math.abs(div) / scaleB).toBeLessThan(1e-6);
    expect(norm(curl) / (2 * h) / scaleB).toBeLessThan(1e-6);
  });
});

describe("biotSavart: linearity, orientation and superposition", () => {
  const wire: Filament = {
    points: [vec3(-0.4, -0.2, 0), vec3(0, 0.3, 0.1), vec3(0.5, -0.1, -0.2), vec3(0.2, 0.4, 0)],
    closed: false,
  };
  const pts = [vec3(0.1, 0.1, 0.4), vec3(-0.6, 0.2, -0.3), vec3(0.9, 0.9, 0.9)];

  it("is linear in the current", () => {
    const B1 = biotSavart(wire, 3, pts);
    const B2 = biotSavart(wire, -6, pts);
    B1.forEach((b, i) => expect(vecRelErr(vec3(-2 * b.x, -2 * b.y, -2 * b.z), B2[i])).toBeLessThan(1e-14));
  });

  it("reversing point order is the same as reversing the current", () => {
    const rev: Filament = { points: [...wire.points].reverse(), closed: false };
    const Bf = biotSavart(wire, 7, pts);
    const Br = biotSavart(rev, -7, pts);
    Bf.forEach((b, i) => expect(vecRelErr(Br[i], b)).toBeLessThan(1e-13));
  });

  it("splitting a wire into pieces and summing gives the same field", () => {
    const p = wire.points;
    const pieces = [
      { filament: { points: [p[0], p[1]], closed: false }, current: 5 },
      { filament: { points: [p[1], p[2], p[3]], closed: false }, current: 5 },
    ];
    const whole = biotSavart(wire, 5, pts);
    const sum = biotSavartSum(pieces, pts);
    whole.forEach((b, i) => expect(vecRelErr(sum[i], b)).toBeLessThan(1e-13));
  });

  it("closed loop equals open polyline plus the closing segment", () => {
    const closed: Filament = { ...wire, closed: true };
    const closing: Filament = { points: [wire.points[3], wire.points[0]], closed: false };
    const a = biotSavart(closed, 2, pts);
    const b = biotSavartSum([{ filament: wire, current: 2 }, { filament: closing, current: 2 }], pts);
    a.forEach((v, i) => expect(vecRelErr(b[i], v)).toBeLessThan(1e-13));
  });
});

describe("midpoint quadrature", () => {
  const wire: Filament = { points: [vec3(-0.5, 0, 0), vec3(0.2, 0.3, 0), vec3(0.6, -0.1, 0)], closed: false };
  const err = (p: Float64Array, k: number) =>
    relErr(
      biotSavartFlat(wire, 1, p, { method: "midpoint", subdivisions: k })[2],
      biotSavartFlat(wire, 1, p)[2],
    );

  it("converges to the exact per-segment field at second order when far from the wire", () => {
    const p = new Float64Array([0.0, -0.3, 0]); // ~0.3 m from the wire
    const order = Math.log2(err(p, 64) / err(p, 128));
    expect(order).toBeGreaterThan(1.9);
    expect(order).toBeLessThan(2.1);
    expect(err(p, 64)).toBeLessThan(1e-4);
  });

  it("is unreliable when the point is closer to the wire than the sub-piece length", () => {
    const p = new Float64Array([0.05, 0.25, 0]); // ~1.3 cm from a 0.76 m segment
    expect(err(p, 16)).toBeGreaterThan(0.05); // h ≈ 4.7 cm > d: >5% error
    expect(err(p, 256)).toBeLessThan(1e-5); // h ≈ 0.3 cm < d: accurate again
  });
});

describe("planarFieldOnGrid", () => {
  it("a planar wire produces a purely out-of-plane field in its own plane", () => {
    const wire: Filament = { points: [vec3(-0.5, -0.3, 0), vec3(0.1, 0.4, 0), vec3(0.6, 0, 0)], closed: false };
    const res = planarFieldOnGrid(wire, 500, { xMin: -1, xMax: 1, yMin: -1, yMax: 1, nx: 41, ny: 41 });
    let maxBz = 0;
    res.bz.forEach((v) => { if (Number.isFinite(v)) maxBz = Math.max(maxBz, Math.abs(v)); });
    expect(res.maxInPlaneComponent).toBe(0);
    expect(maxBz).toBeGreaterThan(0);
  });

  it("indexes nodes as j * nx + i with j = 0 at y = yMin", () => {
    // Current along +x on the x-axis: B_z > 0 above (y > 0), < 0 below.
    const wire: Filament = { points: [vec3(-10, 0, 0), vec3(10, 0, 0)], closed: false };
    const g = { xMin: -1, xMax: 1, yMin: -1, yMax: 1, nx: 3, ny: 3 };
    const res = planarFieldOnGrid(wire, 1, g);
    expect(res.bz[0 * 3 + 1]).toBeLessThan(0); // bottom row
    expect(Number.isNaN(res.bz[1 * 3 + 1])).toBe(true); // on the wire
    expect(res.bz[2 * 3 + 1]).toBeGreaterThan(0); // top row
    expect(res.distance[2 * 3 + 1]).toBeCloseTo(1, 14);
  });
});
