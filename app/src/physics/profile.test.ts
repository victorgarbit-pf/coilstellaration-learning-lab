import { describe, expect, it } from "vitest";
import { Filament } from "./filament";
import {
  bzAlongRay,
  farFieldBzCoefficient,
  localLogSlope,
  logSpace,
  nearFieldMagnitude,
  nearestPointOnFilament,
} from "./profile";
import { vec3 } from "./vector3";

const relErr = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe("nearestPointOnFilament", () => {
  it("projects onto a segment interior and clamps to endpoints", () => {
    const f: Filament = { points: [vec3(0, 0, 0), vec3(2, 0, 0), vec3(2, 2, 0)], closed: false };
    const a = nearestPointOnFilament(f, vec3(0.5, 0.3, 0));
    expect(a.point.x).toBeCloseTo(0.5, 14);
    expect(a.point.y).toBe(0);
    expect(a.distance).toBeCloseTo(0.3, 14);
    expect(a.segment).toBe(0);
    const b = nearestPointOnFilament(f, vec3(-1, -1, 0));
    expect(b.point).toEqual(vec3(0, 0, 0));
    expect(nearestPointOnFilament(f, vec3(2.5, 1, 0)).segment).toBe(1);
  });
});

describe("field profile asymptotes", () => {
  // A 10 m straight wire along x; ray from its midpoint along +y.
  const L = 10;
  const wire: Filament = { points: [vec3(-L / 2, 0, 0), vec3(L / 2, 0, 0)], closed: false };
  const I = 300;
  const d = logSpace(1e-3, 1e4, 141);
  const bz = bzAlongRay(wire, I, vec3(0, 0, 0), vec3(0, 1, 0), d);

  it("approaches the infinite-wire field near the wire (slope −1)", () => {
    const k = 0; // d = 1 mm ≪ L
    expect(relErr(bz[k], nearFieldMagnitude(I, d[k]))).toBeLessThan(1e-7);
    expect(localLogSlope(d, bz, 10)).toBeCloseTo(-1, 5);
  });

  it("approaches the chord current-element field far away (slope −2)", () => {
    const k = d.length - 1; // d = 1e4 m ≫ L
    const coeff = farFieldBzCoefficient(wire, I, vec3(0, 1, 0));
    expect(relErr(bz[k], coeff / (d[k] * d[k]))).toBeLessThan(1e-5);
    expect(localLogSlope(d, bz, d.length - 2)).toBeCloseTo(-2, 4);
  });

  it("uses the chord, not the shape, of a bent open wire far away", () => {
    const bent: Filament = { points: [vec3(-1, 0, 0), vec3(0, 0.7, 0), vec3(0.4, -0.3, 0), vec3(1, 0.2, 0)], closed: false };
    const dir = vec3(0.6, 0.8, 0);
    const far = new Float64Array([1e5]);
    const [b] = bzAlongRay(bent, 50, vec3(0, 0, 0), dir, far);
    expect(relErr(b, farFieldBzCoefficient(bent, 50, dir) / 1e10)).toBeLessThan(1e-4);
  });

  it("has no 1/d² term for a closed wire", () => {
    const closed: Filament = { points: [vec3(0, 0, 0), vec3(1, 0, 0), vec3(0, 1, 0)], closed: true };
    expect(farFieldBzCoefficient(closed, 10, vec3(1, 0, 0))).toBe(0);
  });
});
