/** Step 2.3's surface across a coil: it meets the coil, and is the cut plane for a flat coil. */
import { describe, expect, it } from "vitest";
import coilsetFile from "../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import { CoilsetData, expandCoilset } from "./coilset";
import { spanningSurface } from "./spanningSurface";
import { vec3 } from "./vector3";

describe("surface spanning a coil", () => {
  it("passes through the coil's points, for the real (wavy) coils", () => {
    const coils = expandCoilset(coilsetFile.coilset as CoilsetData, 128);
    for (const c of coils.slice(0, 6)) {
      let x = 0, y = 0;
      for (const p of c.points) {
        x += p.x;
        y += p.y;
      }
      const surf = spanningSurface(c.points, Math.atan2(y, x), 128);
      c.points.forEach((p) => {
        const q = surf.point(Math.hypot(p.x, p.y), p.z);
        expect(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)).toBeLessThan(1e-9);
      });
    }
  });

  it("is the cut plane, with the toroidal direction as normal, for a coil lying in that plane", () => {
    const phi = 0.7;
    const coil = Array.from({ length: 64 }, (_, k) => {
      const t = (2 * Math.PI * k) / 64;
      const R = 1 + 0.3 * Math.cos(t), Z = 0.4 * Math.sin(t);
      return vec3(R * Math.cos(phi), R * Math.sin(phi), Z);
    });
    const s = spanningSurface(coil, phi);
    for (const [R, Z] of [[1, 0], [1.1, 0.2], [0.85, -0.1]]) {
      expect(Math.abs(s.delta(R, Z))).toBeLessThan(1e-12);
      const n = s.normal(R, Z);
      expect(n.x).toBeCloseTo(-Math.sin(phi), 9);
      expect(n.y).toBeCloseTo(Math.cos(phi), 9);
      expect(n.z).toBeCloseTo(0, 9);
    }
  });

  it("outside the coil, takes the offset of the nearest point of the coil (bounded)", () => {
    const coils = expandCoilset(coilsetFile.coilset as CoilsetData, 128);
    const s = spanningSurface(coils[4].points, 0.68);
    const offs = coils[4].points.map((p) => Math.atan2(Math.sin(Math.atan2(p.y, p.x) - 0.68), Math.cos(Math.atan2(p.y, p.x) - 0.68)));
    for (const [R, Z] of [[0.4, 0.5], [1.45, -0.5], [0.45, 0], [1.44, 0.3]]) {
      const d = s.delta(R, Z);
      expect(d).toBeGreaterThanOrEqual(Math.min(...offs) - 1e-12);
      expect(d).toBeLessThanOrEqual(Math.max(...offs) + 1e-12);
    }
  });

  it("has unit normals pointing toward increasing toroidal angle", () => {
    const coils = expandCoilset(coilsetFile.coilset as CoilsetData, 128);
    const c = coils[4];
    const s = spanningSurface(c.points, 0.68);
    for (const [R, Z] of [[1.0, 0], [1.2, 0.1], [0.9, -0.2]]) {
      const n = s.normal(R, Z);
      expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 12);
      const a = 0.68 + s.delta(R, Z);
      expect(-n.x * Math.sin(a) + n.y * Math.cos(a)).toBeGreaterThan(0);
    }
  });
});
