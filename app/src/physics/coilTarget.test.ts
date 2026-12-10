import { describe, expect, it } from "vitest";
import coilsetFile from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { ellipseVertices } from "./filament";
import { fourierSeries, sampleFourierXYZ } from "./fourierCurve";
import { projectOntoBestFitPlane, symmetricEigen3 } from "./projection";
import { closedCurveGap, fourierFromPolygon, resampleClosed, seriesFromSamples } from "./shapeMatch";
import { vec3 } from "./vector3";

describe("fourierSeries (DESC layout [sin N … sin 1, const, cos 1 … cos N])", () => {
  it("puts sin 1 just before the constant and cos 1 just after it", () => {
    // N = 2: [sin2, sin1, const, cos1, cos2]
    const s = 0.7;
    expect(fourierSeries([0, 0, 3, 0, 0], s)).toBe(3);
    expect(fourierSeries([0, 1, 0, 0, 0], s)).toBeCloseTo(Math.sin(s), 15);
    expect(fourierSeries([0, 0, 0, 1, 0], s)).toBeCloseTo(Math.cos(s), 15);
    expect(fourierSeries([1, 0, 0, 0, 0], s)).toBeCloseTo(Math.sin(2 * s), 15);
    expect(fourierSeries([0, 0, 0, 0, 1], s)).toBeCloseTo(Math.cos(2 * s), 15);
  });

  it("rejects an even number of coefficients", () => {
    expect(() => fourierSeries([1, 2], 0)).toThrow();
  });
});

describe("projectOntoBestFitPlane", () => {
  it("recovers a tilted circle exactly, with up along the projected z axis", () => {
    const R = 0.4, c = vec3(1.2, 0.5, 0.1);
    // Circle in the plane spanned by a radial-ish direction e1 and a tilted e2.
    const e1 = vec3(Math.cos(0.4), Math.sin(0.4), 0);
    const e2n = vec3(-0.3 * Math.sin(0.4), 0.3 * Math.cos(0.4), 1);
    const l = Math.hypot(e2n.x, e2n.y, e2n.z);
    const e2 = vec3(e2n.x / l, e2n.y / l, e2n.z / l);
    const pts = Array.from({ length: 64 }, (_, k) => {
      const t = (2 * Math.PI * k) / 64;
      return vec3(c.x + R * (Math.cos(t) * e1.x + Math.sin(t) * e2.x), c.y + R * (Math.cos(t) * e1.y + Math.sin(t) * e2.y), c.z + R * Math.sin(t) * e2.z);
    });
    const p = projectOntoBestFitPlane(pts);
    expect(p.rmsOutOfPlane).toBeLessThan(1e-7); // √(eigenvalue ~1e-17) amplifies rounding
    for (const [u, v] of p.uv) expect(Math.hypot(u, v)).toBeCloseTo(R, 12);
    expect(p.up.z).toBeGreaterThan(0.9);
    expect(p.right.x * p.centroid.x + p.right.y * p.centroid.y).toBeGreaterThan(0); // points outward
  });

  it("diagonalises a symmetric matrix", () => {
    const m = [[4, 1, 0.5], [1, 3, 0.2], [0.5, 0.2, 1]];
    const { values, vectors } = symmetricEigen3(m);
    vectors.forEach((v, i) => {
      const mv = [0, 1, 2].map((r) => m[r][0] * v.x + m[r][1] * v.y + m[r][2] * v.z);
      expect(mv[0]).toBeCloseTo(values[i] * v.x, 12);
      expect(mv[1]).toBeCloseTo(values[i] * v.y, 12);
      expect(mv[2]).toBeCloseTo(values[i] * v.z, 12);
    });
    expect(values[0]).toBeLessThan(values[1]);
  });
});

describe("closedCurveGap", () => {
  it("is zero for the same curve, whatever the vertex placement", () => {
    const sq = [vec3(0, 0, 0), vec3(1, 0, 0), vec3(1, 1, 0), vec3(0, 1, 0)];
    const sqMore = resampleClosed(sq, 40);
    expect(closedCurveGap(sq, sqMore)).toBeLessThan(1e-12);
  });

  it("equals the offset between two concentric circles", () => {
    const a = ellipseVertices(1, 1, 2000), b = ellipseVertices(1.1, 1.1, 2000);
    expect(closedCurveGap(a, b)).toBeCloseTo(0.1, 4);
  });
});

describe("exported CoilStellaration coilset", () => {
  const cs = coilsetFile.coilset;
  const coils = cs.coil_x_n.map((x, k) => sampleFourierXYZ({ x, y: cs.coil_y_n[k], z: cs.coil_z_n[k] }, 256));

  it("has 2N+1 coefficients per coil and one current per coil", () => {
    for (const k of cs.coil_x_n.keys()) {
      expect(cs.coil_x_n[k].length % 2).toBe(1);
      expect(cs.coil_y_n[k].length).toBe(cs.coil_x_n[k].length);
      expect(cs.coil_z_n[k].length).toBe(cs.coil_x_n[k].length);
    }
    expect(cs.currents.length).toBe(cs.coil_x_n.length);
  });

  it("places the unique coils inside one half field period, in toroidal order", () => {
    // A layout error (e.g. sin/cos swapped) would scatter the curves, not give this.
    const halfPeriod = Math.PI / cs.n_field_periods;
    let prev = -Infinity;
    for (const pts of coils) {
      const c = pts.reduce((s, p) => vec3(s.x + p.x, s.y + p.y, s.z + p.z), vec3(0, 0, 0));
      const phi = Math.atan2(c.y, c.x);
      expect(phi).toBeGreaterThan(0);
      expect(phi).toBeLessThan(halfPeriod);
      expect(phi).toBeGreaterThan(prev);
      prev = phi;
    }
  });

  it("is close to planar, so a face-on projection is a fair 2D picture", () => {
    for (const pts of coils) {
      const p = projectOntoBestFitPlane(pts);
      const size = Math.max(...p.uv.map(([u, v]) => Math.hypot(u, v)));
      expect(p.rmsOutOfPlane / size).toBeLessThan(0.25);
      expect(size).toBeLessThan(0.95); // fits the ±1 m plot at true scale
    }
  });

  it("can be matched with 8 points: even spacing along each outline beats the 2.5 cm threshold", () => {
    for (const pts of coils) {
      const t = projectOntoBestFitPlane(pts).uv.map(([u, v]) => vec3(u, v, 0));
      expect(closedCurveGap(t, resampleClosed(t, 8))).toBeLessThan(0.02);
    }
  });
});

describe("seriesFromSamples / fourierFromPolygon (Step 2.3's Convert button)", () => {
  it("recovers an N = 3 series exactly from 16 samples in DESC layout", () => {
    const c = [0.01, -0.02, 0.3, 0.05, 0.4, 0.17, -0.03];
    const samples = Array.from({ length: 16 }, (_, k) => fourierSeries(c, (2 * Math.PI * k) / 16));
    seriesFromSamples(samples, 3).forEach((v, i) => expect(v).toBeCloseTo(c[i], 12));
  });

  it("turns a finely sampled circle of radius R into X = R cos s, Y = R sin s", () => {
    const f = fourierFromPolygon(ellipseVertices(0.4, 0.4, 720), 3);
    // [sin3, sin2, sin1, const, cos1, cos2, cos3]
    expect(f.u[4]).toBeCloseTo(0.4, 4);
    expect(f.v[2]).toBeCloseTo(0.4, 4);
    for (const i of [0, 1, 3, 5, 6]) expect(Math.abs(f.u[i])).toBeLessThan(1e-4);
    for (const i of [0, 1, 3, 4, 5, 6]) expect(Math.abs(f.v[i])).toBeLessThan(1e-4);
  });

  it("rounds the corners of a square of 4 nodes but keeps its size, centre and direction", () => {
    const square = [vec3(1, 1, 0), vec3(-1, 1, 0), vec3(-1, -1, 0), vec3(1, -1, 0)].map((p) => vec3(p.x + 0.2, p.y, 0));
    const f = fourierFromPolygon(square, 3);
    expect(f.u[3]).toBeCloseTo(0.2, 10); // centre
    expect(f.v[3]).toBeCloseTo(0, 10);
    const curve = Array.from({ length: 64 }, (_, k) => vec3(fourierSeries(f.u, (2 * Math.PI * k) / 64), fourierSeries(f.v, (2 * Math.PI * k) / 64), 0));
    expect(closedCurveGap(curve, square)).toBeLessThan(0.06); // close to the square, corners rounded
    const area = curve.reduce((a, p, k) => { const q = curve[(k + 1) % 64]; return a + (p.x * q.y - q.x * p.y) / 2; }, 0);
    expect(area).toBeGreaterThan(3); // counter-clockwise like the nodes, area near 4
  });
});
