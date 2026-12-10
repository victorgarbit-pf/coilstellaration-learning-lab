/**
 * The REGCOIL export (scientific-data/export_regcoil.py) evaluated in the browser, checked
 * against REGCOIL's own numbers: its grid values of Φ, its max |K| for every λ, and the
 * contours the pipeline cut into coils.
 */

import { describe, expect, it } from "vitest";
import rc from "../data/regcoil_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { potentialGrid, potentialSv, windingGrid, windingPoint } from "./regcoil";
import { BoundaryData, surfacePoint } from "./surface";

const ws = rc.winding_surface;
const modes = rc.potential_modes;
const G = rc.net_currents.G_net_poloidal_A;
const NFP = rc.plasma.n_field_periods;
const nT = rc.grid.ntheta, nZ = rc.grid.nzeta;
const span = (2 * Math.PI) / NFP;
const pts = windingGrid(ws, nT, nZ, span);

describe("REGCOIL current potential", () => {
  it("reproduces REGCOIL's grid values of Φ_sv for the chosen λ (to the export's 7 digits)", () => {
    const g = potentialGrid(pts, modes, rc.potentials[rc.chosen_potential_grid.lambda_index].phi_sv_mn, G, nT, nZ, span);
    const ref = rc.chosen_potential_grid.phi_sv_A;
    const scale = Math.max(...ref.map(Math.abs));
    let worst = 0;
    for (let k = 0; k < ref.length; k++) worst = Math.max(worst, Math.abs(g.phiSv[k] - ref[k]));
    expect(worst / scale).toBeLessThan(1e-5);
  });

  it("reproduces REGCOIL's max |K| for all nine solves", () => {
    for (const p of rc.potentials) {
      const g = potentialGrid(pts, modes, p.phi_sv_mn, G, nT, nZ, span);
      const maxK = Math.max(...g.k);
      expect(Math.abs(maxK / rc.lambda_scan.max_K_A_per_m[p.lambda_index] - 1)).toBeLessThan(1e-3);
    }
  });

  it("the chosen solve meets the max |K| target set from the coil-to-coil requirement", () => {
    const ls = rc.lambda_scan;
    const a = rc.plasma.minor_radius_m;
    const target = G / (ls.n_coils_total * rc.settings.requirements.normalized_min_coil_to_coil_distance * a);
    expect(target).toBeCloseTo(ls.target_value_A_per_m, 3);
    expect(Math.abs(ls.max_K_A_per_m[ls.chosen_index] / target - 1)).toBeLessThan(1e-5);
  });
});

describe("contours and coils", () => {
  it("contour vertices lie on the winding surface and on their level of Φ·NFP/G", () => {
    const chosen = rc.potentials[rc.contours.lambda_index].phi_sv_mn;
    for (const c of rc.contours.polylines) {
      for (let k = 0; k < c.zeta.length; k += 7) {
        const p = windingPoint(ws, c.theta[k], c.zeta[k]).position;
        const [x, y, z] = c.xyz[k];
        expect(Math.hypot(p.x - x, p.y - y, p.z - z)).toBeLessThan(5e-5);
        // Marching squares interpolates linearly on the 64×64 grid: the level holds to grid accuracy.
        const phi = potentialSv(modes, chosen, c.theta[k], c.zeta[k]).value + (G * c.zeta[k]) / (2 * Math.PI);
        const level = ((phi * NFP) / G) % 1;
        const d = Math.abs(level - c.level);
        expect(Math.min(d, 1 - d)).toBeLessThan(5e-3);
      }
    }
  });

  it("each of the 36 filaments carries G/36 before the B₀ = 1 T scaling", () => {
    expect(rc.contours.coil_current_before_scaling_A).toBeCloseTo(G / 36, 3);
    expect(rc.coils.currents_A_after_scaling[0]).toBeCloseTo(rc.contours.coil_current_before_scaling_A * rc.coils.current_scale_factor_to_B0_1T, 3);
  });

  it("the winding surface sits `separation` outside the plasma boundary", () => {
    const b = example.boundary as BoundaryData;
    const sep = rc.winding_surface.separation_m;
    // A few winding-surface points; distance to a dense sampling of the boundary near the same φ.
    for (const [theta, zeta] of [[0, 0], [1.3, 0.4], [3.1, 1.0], [4.7, 1.9]]) {
      const p = windingPoint(ws, theta, zeta).position;
      let best = Infinity;
      for (let j = 0; j < 200; j++) {
        for (let i = -30; i <= 30; i++) {
          const q = surfacePoint(b, (2 * Math.PI * j) / 200, zeta + i * 0.005).position;
          best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
        }
      }
      expect(Math.abs(best - sep)).toBeLessThan(2e-3);
    }
  });
});
