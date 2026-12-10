/**
 * Geometry, symmetry expansion and field of a real coilset, checked against DESC 0.17.1
 * itself (fixture written by scientific-data/export_desc_fixture.py).
 */
import { describe, expect, it } from "vitest";
import coilsetFile from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import fixture from "../data/desc_fixture_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { biotSavartSum } from "./biotSavart";
import { asFilaments, expandCoilset, meanCurveDistance, planeCrossings, stellaratorFlip, stellaratorMirror, sweptCoilset } from "./coilset";
import { Vector3, norm, sub, vec3 } from "./vector3";

const cs = coilsetFile.coilset;
const nS = fixture.s.length;

describe("expandCoilset vs DESC", () => {
  const coils = expandCoilset(cs, nS);

  it("produces n_unique × 2 × NFP coils with DESC's currents, in DESC's order", () => {
    expect(coils.length).toBe(cs.coil_x_n.length * 2 * cs.n_field_periods);
    expect(coils.map((c) => c.current)).toEqual(fixture.currents);
  });

  it("matches DESC's coil positions (Fourier evaluation + reflection + rotation) to 1e-12 m", () => {
    let worst = 0;
    coils.forEach((c, i) =>
      c.points.forEach((p, k) => {
        const [x, y, z] = fixture.positions[i][k];
        worst = Math.max(worst, norm(sub(p, vec3(x, y, z))));
      }),
    );
    expect(worst).toBeLessThan(1e-12);
  });
});

describe("Biot–Savart on the real coilset vs DESC", () => {
  const pts = fixture.points.map(([x, y, z]) => vec3(x, y, z));
  const toV = (b: number[][]) => b.map(([x, y, z]) => vec3(x, y, z));
  const maxRel = (a: Vector3[], ref: Vector3[]) => Math.max(...a.map((b, i) => norm(sub(b, ref[i])) / norm(ref[i])));
  const ours = (samples: number) => biotSavartSum(asFilaments(expandCoilset(cs, samples)), pts);

  it("converges to DESC's fine-quadrature field as O(1/n²) in the number of polyline segments", () => {
    const fine = toV(fixture.B_fine);
    const e128 = maxRel(ours(128), fine), e256 = maxRel(ours(256), fine);
    expect(e256).toBeLessThan(3e-4); // the polyline's own error at 256 segments (what Step 2.4 uses)
    expect(e128 / e256).toBeGreaterThan(3.5);
    expect(maxRel(ours(2048), fine)).toBeLessThan(1e-5);
  });

  it("DESC's default quadrature grid is ~1.5e-3 off on this coilset (documented, not a bug here)", () => {
    const e = maxRel(toV(fixture.B), toV(fixture.B_fine));
    expect(e).toBeGreaterThan(5e-4);
    expect(e).toBeLessThan(5e-3);
  });
});

describe("symmetry of the expanded coilset's field", () => {
  // Independent of DESC: the full coilset must have NFP-fold rotational symmetry and
  // stellarator symmetry, which only holds if mirrors, order and current signs are right.
  const filaments = asFilaments(expandCoilset(cs, 128));
  const nfp = cs.n_field_periods;
  const B = (R: number, phi: number, Z: number) => biotSavartSum(filaments, [vec3(R * Math.cos(phi), R * Math.sin(phi), Z)])[0];
  const cyl = (b: Vector3, phi: number) => ({ R: b.x * Math.cos(phi) + b.y * Math.sin(phi), P: -b.x * Math.sin(phi) + b.y * Math.cos(phi), Z: b.z });

  it("repeats every 2π/NFP in toroidal angle", () => {
    const phi = 0.37, b0 = cyl(B(1.0, phi, 0.1), phi), b1 = cyl(B(1.0, phi + (2 * Math.PI) / nfp, 0.1), phi + (2 * Math.PI) / nfp);
    expect(b1.R).toBeCloseTo(b0.R, 10);
    expect(b1.P).toBeCloseTo(b0.P, 10);
    expect(b1.Z).toBeCloseTo(b0.Z, 10);
  });

  it("is stellarator-symmetric: (B_R, B_φ, B_Z)(R, −φ, −Z) = (−B_R, B_φ, B_Z)(R, φ, Z)", () => {
    const phi = 0.37, a = cyl(B(1.05, phi, 0.12), phi), b = cyl(B(1.05, -phi, -0.12), -phi);
    expect(b.R).toBeCloseTo(-a.R, 10);
    expect(b.P).toBeCloseTo(a.P, 10);
    expect(b.Z).toBeCloseTo(a.Z, 10);
  });
});

describe("stellaratorFlip (Step 2.4's animation)", () => {
  it("a half turn is the stellarator mirror; the turn keeps distances to its axis and the axis itself", () => {
    for (const nfp of [1, 3, 5]) {
      for (const p of [vec3(1.1, 0.2, 0.3), vec3(-0.4, 0.9, -0.25), vec3(0.7, -0.6, 0)]) {
        const m = stellaratorMirror(p, nfp), f = stellaratorFlip(p, nfp, Math.PI);
        expect(norm(sub(f, m))).toBeLessThan(1e-12);
        expect(norm(sub(stellaratorFlip(p, nfp, 0), p))).toBeLessThan(1e-12);
        expect(norm(stellaratorFlip(p, nfp, 1.234))).toBeCloseTo(norm(p), 12); // a rotation about a line through the origin
      }
      const onAxis = vec3(Math.cos(Math.PI / nfp), Math.sin(Math.PI / nfp), 0);
      expect(norm(sub(stellaratorFlip(onAxis, nfp, 0.8), onAxis))).toBeLessThan(1e-12);
    }
  });
});

describe("planeCrossings (Step 2.4's cross-section)", () => {
  it("finds the one crossing of a horizontal ring around the z axis, on the right half-plane", () => {
    const ring = Array.from({ length: 360 }, (_, k) => vec3(Math.cos((2 * Math.PI * k) / 360), Math.sin((2 * Math.PI * k) / 360), 0.1));
    for (const phi of [0.3, 2, 4.5]) {
      const c = planeCrossings(ring, phi);
      expect(c).toHaveLength(1);
      expect(c[0].R).toBeCloseTo(1, 4); // chord of a 1° segment
      expect(c[0].Z).toBeCloseTo(0.1, 12);
    }
  });

  it("finds a crossing for every real coil that the plane cuts, in pairs (no coil links the z axis)", () => {
    const coils = expandCoilset(cs, 256);
    for (const phi of [0, 0.4, 1.3, 2.9]) {
      let total = 0;
      for (const c of coils) {
        const n = planeCrossings(c.points, phi).length;
        expect(n % 2).toBe(0);
        total += n;
      }
      expect(total).toBeGreaterThan(0);
    }
  });
});

describe("sweptCoilset (Step 2.4's sweep of the learner's 2D coil)", () => {
  // A 2D ellipse raised above the midplane, u = 0.5 cos s, v = 0.1 + 0.3 sin s, DESC layout N = 1: [sin, const, cos].
  const series = { u: [0, 0, 0.5], v: [0.3, 0.1, 0] };
  const opts = { R0: 1, scale: 0.8, nfp: 3, nUnique: 6, current: 1e5 };
  const cs = sweptCoilset(series, opts);
  const coils = expandCoilset(cs, 64);
  const angle = (ps: Vector3[]) => {
    const c = ps.reduce((a, p) => vec3(a.x + p.x, a.y + p.y, a.z + p.z), vec3(0, 0, 0));
    return ((Math.atan2(c.y, c.x) * 180) / Math.PI + 360) % 360;
  };

  it("stands each stored coil upright in its plane: R = R0 + scale·u, Z = scale·v", () => {
    cs.phis.forEach((phi, i) => {
      for (const p of expandCoilset({ ...cs, coil_x_n: [cs.coil_x_n[i]], coil_y_n: [cs.coil_y_n[i]], coil_z_n: [cs.coil_z_n[i]], is_stellarator_symmetric: false, n_field_periods: 1 }, 32)[0].points) {
        expect(-p.x * Math.sin(phi) + p.y * Math.cos(phi)).toBeCloseTo(0, 12); // in the plane
        const R = Math.hypot(p.x, p.y);
        expect(((R - opts.R0) / 0.4) ** 2 + ((p.z - 0.08) / 0.24) ** 2).toBeCloseTo(1, 12); // the scaled ellipse
      }
    });
  });

  it("expands to 36 coils evenly spaced every 10°, in sweep order", () => {
    expect(coils.length).toBe(36);
    coils.forEach((c, k) => expect(angle(c.points)).toBeCloseTo(5 + 10 * k, 9));
  });

  it("mirrors coils upside down with the current reversed, as stellarator symmetry requires", () => {
    const zs = (i: number) => coils[i].points.map((p) => p.z);
    expect(coils[6].current).toBe(-opts.current);
    // the mirror image of the last stored coil (at 55°) sits at 65°, flipped in z
    expect(Math.max(...zs(6))).toBeCloseTo(-Math.min(...zs(5)), 12);
    expect(Math.min(...zs(6))).toBeCloseTo(-Math.max(...zs(5)), 12);
  });

  it("with a poloidal twist, turns every one of the 36 coils by NFP·φ (one turn per period), mirror included", () => {
    // An up-down symmetric ellipse, u = 0.5 cos s, v = 0.3 sin s: its long axis shows the turn.
    const tw = expandCoilset(sweptCoilset({ u: [0, 0, 0.5], v: [0.3, 0, 0] }, { ...opts, turnsPerPeriod: 1 }), 64);
    tw.forEach((c, k) => {
      const phi = ((5 + 10 * k) * Math.PI) / 180;
      // farthest point from the coil's centre (R0, 0) gives the long axis, defined modulo π
      const far = c.points.reduce((a, p) => (Math.hypot(Math.hypot(p.x, p.y) - opts.R0, p.z) > Math.hypot(Math.hypot(a.x, a.y) - opts.R0, a.z) ? p : a));
      const axis = Math.atan2(far.z, Math.hypot(far.x, far.y) - opts.R0);
      const diff = (axis - 3 * phi) % Math.PI;
      expect(Math.min(Math.abs(diff), Math.PI - Math.abs(diff))).toBeLessThan(0.06);
    });
  });
});

describe("meanCurveDistance", () => {
  const circle = (r: number, z: number, n = 2000) => Array.from({ length: n }, (_, k) => vec3(r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n), z));
  it("is 0 for the same curve, whatever the sampling, and d for a copy shifted by d", () => {
    expect(meanCurveDistance(circle(1, 0), circle(1, 0, 1500))).toBeLessThan(1e-5);
    expect(meanCurveDistance(circle(1, 0), circle(1, 0.01))).toBeCloseTo(0.01, 6);
    expect(meanCurveDistance(circle(1, 0), circle(1.02, 0))).toBeCloseTo(0.02, 6);
  });
});
