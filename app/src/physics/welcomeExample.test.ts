/**
 * The welcome page's example (scientific-data/export_welcome.py): a second results row, chosen
 * for its smooth coils. Checks the files belong together and that the app's own Biot–Savart
 * reproduces the dataset's summary of |B·n|/|B| for it, on the metric grid of surface.test.ts
 * (DESC LinearGrid(M=80, N=80): half a poloidal turn × one field period, θ_DESC = −θ).
 */
import { describe, expect, it } from "vitest";
import welcome from "../data/welcome_Dbo6dqcRFGaTZz64rTo5XCB.json";
import descFile from "../data/coilset_D8NKF9xk7GBJn84mTHs3RxA.json";
import { CoilsetData, asFilaments, expandCoilset } from "./coilset";
import { BoundaryData, normalField, surfaceGrid } from "./surface";

const b = welcome.boundary as BoundaryData;
const cs = descFile.coilset as CoilsetData;
const row = welcome.results_row;

describe("welcome example", () => {
  it("links the coilset to its results row, with matching periods and coil count", () => {
    expect(descFile.provenance.id).toBe(welcome.ids.desc_coilset_id);
    expect(cs.n_field_periods).toBe(b.n_field_periods);
    expect(cs.n_field_periods).toBe(row["boundary.n_field_periods"]);
    expect(cs.coil_x_n.length).toBe(row["desc_metrics/n_coils_per_half_period"]);
    expect(expandCoilset(cs, 4).length).toBe(30);
  });

  it("reproduces the dataset's max and mean |B·n|/|B|", () => {
    const nT = 81, nZ = 161, nfp = b.n_field_periods;
    const thetas = Array.from({ length: nT }, (_, j) => -((j + 0.5) * Math.PI) / nT);
    const phis = Array.from({ length: nZ }, (_, i) => (i * 2 * Math.PI) / (nfp * nZ));
    const f = normalField(asFilaments(expandCoilset(cs, 256)), surfaceGrid(b, thetas, phis));
    let max = 0, sum = 0;
    for (let k = 0; k < f.bn.length; k++) {
      const e = Math.abs(f.bn[k]) / f.bmag[k];
      max = Math.max(max, e);
      sum += e;
    }
    expect(Math.abs(max - row["desc_metrics/normalized_field_error/max"])).toBeLessThan(3e-4);
    expect(Math.abs(sum / f.bn.length - row["desc_metrics/normalized_field_error/mean"])).toBeLessThan(1e-4);
  }, 120000);
});
