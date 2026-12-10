/**
 * The curated real example (scientific-data/export_example.py): one row of CoilStellaration's
 * `results` table, with its boundary, requirements, REGCOIL and DESC coilsets and both metrics
 * records. These tests check the export is self-consistent and that the app's own geometry
 * reproduces numbers CoilStellaration computed, before any chapter builds on it.
 */
import { describe, expect, it } from "vitest";
import example from "../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import regcoilFile from "../data/coilset_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import descFile from "../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import { CoilsetData, expandCoilset, uniqueCoilSeries } from "./coilset";
import { filamentLength } from "./filament";
import { sampleFourierXYZ } from "./fourierCurve";

const sources = [
  { name: "regcoil", coilset: regcoilFile.coilset as CoilsetData, id: regcoilFile.provenance.id, metrics: example.metrics.regcoil },
  { name: "desc", coilset: descFile.coilset as CoilsetData, id: descFile.provenance.id, metrics: example.metrics.desc },
] as const;

describe("real example: provenance and consistency", () => {
  it("links the coilset files to the results row", () => {
    expect(example.ids.regcoil_coilset_id).toBe(sources[0].id);
    expect(example.ids.desc_coilset_id).toBe(sources[1].id);
  });

  it("is the example of CoilStellaration's examples/run_regcoil.py and run_desc.py", () => {
    expect(example.ids.requirements_id).toBe("DegvKVVq5bPPwbVTAiEhPfR");
    expect(example.ids.vmecpp_wout_id).toBe("DHTyQRcz3UAR3upPKKvCMfo");
  });

  it("has the same requirements in the requirements record and the results row", () => {
    const r = example.requirements;
    const row = example.results_row;
    expect(row["reqs/normalized_min_coil_to_coil_distance"]).toBe(r.normalized_min_coil_to_coil_distance);
    expect(row["reqs/normalized_min_coil_plasma_distance"]).toBe(r.normalized_min_coil_plasma_distance);
    expect(row["reqs/normalized_max_coil_curvature"]).toBe(r.normalized_max_coil_curvature);
    expect(row["reqs/n_coils_per_half_period"]).toBe(r.n_coils_per_half_period);
  });

  it("agrees on field periods and coil counts across boundary, coilsets and metrics", () => {
    const nfp = example.boundary.n_field_periods;
    for (const s of sources) {
      expect(s.coilset.n_field_periods).toBe(nfp);
      expect(s.coilset.coil_x_n.length).toBe(example.requirements.n_coils_per_half_period);
      expect(s.metrics.n_coils_per_half_period).toBe(example.requirements.n_coils_per_half_period);
      // Per-coil distances cover every symmetry-expanded coil.
      expect(s.metrics.coil_to_coil_min_distances.length).toBe(expandCoilset(s.coilset, 4).length);
    }
  });

  it("stores the surface field error on the grid it describes", () => {
    for (const s of sources) {
      const g = s.metrics.surface_grid;
      expect(s.metrics.normalized_field_error.length).toBe(g.n_theta * g.n_zeta);
      expect(s.metrics.coil_curvatures.length).toBe(s.coilset.coil_x_n.length);
      expect(s.metrics.coil_curvatures[0].length).toBe(s.metrics.coil_eval_grid.n);
    }
  });

  it("records the coilsets' own currents in the metrics", () => {
    for (const s of sources) expect(s.metrics.coil_currents).toEqual(s.coilset.currents);
  });

  it("uses one plasma (same minor radius) for both coilsets", () => {
    expect(example.metrics.desc.minor_radius).toBe(example.metrics.regcoil.minor_radius);
  });
});

describe("real example: the app's geometry reproduces CoilStellaration's metrics", () => {
  it.each(sources)("$name: coil lengths from fourierCurve.ts match metrics.coil_lengths", (s) => {
    s.metrics.coil_lengths.forEach((ref, i) => {
      const L = filamentLength({ points: sampleFourierXYZ(uniqueCoilSeries(s.coilset, i), 4096), closed: true });
      expect(Math.abs(L - ref) / ref).toBeLessThan(1e-6);
    });
  });

  it.each(sources)("$name: normalized distances are the raw distances over the minor radius", (s) => {
    const a = s.metrics.minor_radius;
    s.metrics.coil_to_coil_min_distances.forEach((d, i) =>
      expect(s.metrics.normalized_coil_to_coil_min_distances[i]).toBeCloseTo(d / a, 12),
    );
  });
});
