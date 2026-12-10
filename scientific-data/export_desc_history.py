# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "coilstellaration @ git+https://github.com/proximafusion/coilstellaration@c60811baedecca5b879d74acb16d51c2aac3cb52",
# ]
# ///
"""Re-run CoilStellaration's DESC coilset refinement and record every optimizer step.

Run from the repository root (CPU only is fine):

    uv run scientific-data/export_desc_history.py [MAXITER]

MAXITER defaults to DEFAULT_MAXITER below, a deliberately short run (CoilStellaration's
production default is 500) so that the trajectory stays small and the run takes minutes.

What it does, using CoilStellaration's own code at commit c60811b (installed from git):
- loads the curated row's inputs from the dataset exactly as `examples/run_desc.py`
  does: requirements DegvKVVq5bPPwbVTAiEhPfR, VMEC++ wout DHTyQRcz3UAR3upPKKvCMfo
  (converted to a DESC equilibrium with `desc_utils.desc_equilibrium_from_vmecpp_wout`),
  and the REGCOIL warm start DPT3MjzMbmJw5VV2mUrWrmQ, rescaled to B_0 = 1 T;
- runs `data_generation_tasks.optimize_coilset_using_desc` with
  `types.DescOptimizerSettings(maxiter=MAXITER)`, every other setting at its default
  (fmin-auglag-bfgs, 32x32 surface grid, 128-point coil grid, tolerances 1e-15; the
  default maxiter is 500). `examples/run_desc.py` uses maxiter=10 as a demo;
  `examples/run_benchmark_scoring.py` uses the defaults with its own maxiter. The dataset does not record the settings it was generated
  with (no solve-results column in `results`), so this is the closest re-run the code
  supports, not a verified replay;
- captures DESC's own result dict. DESC 0.17.1 `Optimizer.optimize` returns
  `result["history"]`: the parameters after every *accepted* step of `fmin_auglag`
  (desc/optimize/aug_lagrangian.py appends to `allx` only when a step is accepted;
  desc/optimize/optimizer.py unpacks `allx` into `history`). Nothing is interpolated:
  each exported step is one of those recorded iterates.

For each kept step it evaluates, with the optimizer's own objective objects, the
objective (0.1*lambda*CoilLength + 0.1*(1-lambda)*QuadraticFlux, DESC sum-of-squares
form) and its two parts, the raw constraint values, and CoilStellaration's benchmark
metrics (`metrics_utils_v2.evaluate_coilset_metrics` on the row's stored DESC
equilibrium DJHwZ4ZndZxqmVTnsHiV3Vf, reduced with `data_utils.metrics_to_requirement_metrics`).
Finally it compares the re-run's result with the dataset's DESC coilset
DaHxuDio4kswuPXTzRn9E97.

Environment: DESC_HISTORY_OUT overrides the output path (for tests), and
DESC_HISTORY_CACHE names a directory where the dataset records are kept between runs.
"""

from __future__ import annotations

import copy
import datetime
import json
import logging
import os
import pathlib
import sys
import time

import jax
import numpy as np
from coilstellaration import (
    coilset_optimization_utils,
    coilset_utils,
    data_generation_tasks,
    data_utils,
    desc_utils,
    metrics_utils_v2,
    types,
)
from constellaration.mhd import vmec_utils
from desc import __version__ as desc_version
from desc.grid import LinearGrid
from desc.optimize import Optimizer

logging.basicConfig(level=logging.INFO, force=True)
for name in ("httpx", "httpx2", "absl", "geometry.surface.surface_types", "storage.google_cloud"):
    logging.getLogger(name).setLevel(logging.ERROR)
log = logging.getLogger("export_desc_history")

DATA = pathlib.Path(__file__).resolve().parent.parent / "app" / "src" / "data"
COILSTELLARATION_COMMIT = "c60811baedecca5b879d74acb16d51c2aac3cb52"

REQUIREMENTS_ID = "DegvKVVq5bPPwbVTAiEhPfR"
VMECPP_WOUT_ID = "DHTyQRcz3UAR3upPKKvCMfo"
DESC_EQUILIBRIUM_ID = "DJHwZ4ZndZxqmVTnsHiV3Vf"
REGCOIL_COILSET_ID = "DPT3MjzMbmJw5VV2mUrWrmQ"
DATASET_DESC_COILSET_ID = "DaHxuDio4kswuPXTzRn9E97"

DEFAULT_MAXITER = 40
MAX_KEPT = 40
SIG = 10  # significant digits kept in the JSON
N_COMPARE = 400  # curve samples per coil for the geometric comparison


def r(x):
    """Round floats (recursively) to SIG significant digits for a compact file."""
    if isinstance(x, dict):
        return {k: r(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [r(v) for v in x]
    if isinstance(x, (np.ndarray, jax.Array)):
        return r(np.asarray(x).tolist())
    if isinstance(x, (float, np.floating)):
        return float(f"{float(x):.{SIG}g}")
    if isinstance(x, np.integer):
        return int(x)
    return x


class RecordingOptimizer(Optimizer):
    """DESC's Optimizer, unchanged, except that it keeps what `optimize` built and
    returned, so the iterates DESC already stores can be read afterwards."""

    captured: dict = {}

    def optimize(self, things, objective, constraints=(), **kwargs):
        t0 = time.perf_counter()
        out = super().optimize(things, objective, constraints, **kwargs)
        RecordingOptimizer.captured = dict(
            objective=objective,
            constraints=constraints,
            things=out[0],
            result=out[1],
            kwargs={k: v for k, v in kwargs.items()},
            wall_s=time.perf_counter() - t0,
        )
        return out


def coilset_fields(cs: types.Coilset) -> dict:
    return {
        "coil_x_n": np.asarray(cs.coil_x_n).tolist(),
        "coil_y_n": np.asarray(cs.coil_y_n).tolist(),
        "coil_z_n": np.asarray(cs.coil_z_n).tolist(),
        "currents": np.asarray(cs.currents).tolist(),
    }


def requirement_metrics(eq_stored, cs: types.Coilset) -> dict:
    m = metrics_utils_v2.evaluate_coilset_metrics(
        eq=eq_stored, coilset=coilset_utils.coilstellaration_to_desc(cs, check_intersection=False)
    )
    rm = data_utils.metrics_to_requirement_metrics(m)
    return {
        "max_normalized_field_error": rm.max_normalized_field_error,
        "mean_normalized_field_error": float(np.mean(np.asarray(m.normalized_field_error))),
        "min_normalized_coil_to_coil_distance": rm.min_normalized_coil_to_coil_distance,
        "min_normalized_coil_to_plasma_distance": rm.min_normalized_coil_to_plasma_distance,
        "max_normalized_coil_curvature": rm.max_normalized_coil_curvature,
        "total_coil_length_m": float(np.sum(np.asarray(m.coil_lengths))),
        "total_normalized_coil_length": float(np.sum(np.asarray(m.normalized_coil_lengths))),
        "on_axis_average_magnetic_field_T": float(m.on_axis_average_magnetic_field),
    }


def positions(cs: types.Coilset) -> np.ndarray:
    """(n_coils_expanded, N_COMPARE, 3) xyz positions at s_k = 2 pi k / N_COMPARE."""
    desc_cs = coilset_utils.coilstellaration_to_desc(cs, check_intersection=False)
    s = np.linspace(0, 2 * np.pi, N_COMPARE, endpoint=False)
    return np.asarray(desc_cs._compute_position(grid=LinearGrid(zeta=s), basis="xyz"))


def compare(a: types.Coilset, b: types.Coilset, minor_radius: float) -> dict:
    """How far coilset `a` (re-run) is from `b` (dataset)."""
    out: dict = {}
    if np.asarray(a.coil_x_n).shape == np.asarray(b.coil_x_n).shape:
        for key in ("coil_x_n", "coil_y_n", "coil_z_n"):
            da, db = np.asarray(getattr(a, key)), np.asarray(getattr(b, key))
            out[f"{key}_max_abs_diff_m"] = float(np.max(np.abs(da - db)))
        keys = ("coil_x_n", "coil_y_n", "coil_z_n")
        ca = np.concatenate([np.asarray(getattr(a, k)).ravel() for k in keys])
        cb = np.concatenate([np.asarray(getattr(b, k)).ravel() for k in keys])
        out["coefficients_relative_l2_diff"] = float(np.linalg.norm(ca - cb) / np.linalg.norm(cb))
    else:
        out["coefficients_note"] = (
            f"different Fourier orders ({np.asarray(a.coil_x_n).shape[1]} vs "
            f"{np.asarray(b.coil_x_n).shape[1]} modes): geometry compared only"
        )
    ia, ib = np.asarray(a.currents), np.asarray(b.currents)
    out["currents_max_relative_diff"] = float(np.max(np.abs(ia - ib) / np.abs(ib)))
    pa, pb = positions(a), positions(b)
    n_unique = int(np.asarray(a.coil_x_n).shape[0])
    pa, pb = pa[:n_unique], pb[:n_unique]
    same_s = np.linalg.norm(pa - pb, axis=-1)  # (coil, s)
    # Parametrisation-free: distance from each point of one curve to the nearest
    # sample of the other, both ways (a discrete Hausdorff distance per coil).
    haus = []
    for i in range(n_unique):
        d = np.linalg.norm(pa[i][:, None, :] - pb[i][None, :, :], axis=-1)
        haus.append(max(d.min(axis=1).max(), d.min(axis=0).max()))
    haus = np.asarray(haus)
    out["per_coil_max_same_s_distance_m"] = same_s.max(axis=1).tolist()
    out["per_coil_hausdorff_distance_m"] = haus.tolist()
    out["max_hausdorff_distance_normalized"] = float(haus.max() / minor_radius)
    out["mean_same_s_distance_normalized"] = float(same_s.mean() / minor_radius)
    out["geometry_note"] = (
        f"unique coils sampled at {N_COMPARE} equally spaced s; distances normalized by "
        "the minor radius; Hausdorff = max over both curves of the distance to the "
        "nearest sample of the other curve"
    )
    return out


def cached(name: str, cls, load):
    """Load a dataset record, keeping a local JSON copy when DESC_HISTORY_CACHE is set
    (the dataset reads take tens of minutes; the copy is the record, unchanged)."""
    cache_dir = os.environ.get("DESC_HISTORY_CACHE")
    if not cache_dir:
        return load()
    path = pathlib.Path(cache_dir) / f"{name}.json"
    if path.exists():
        return cls.model_validate_json(path.read_text())
    obj = load()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(obj.model_dump_json())
    return obj


def main() -> None:
    maxiter = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_MAXITER
    out_path = pathlib.Path(
        os.environ.get("DESC_HISTORY_OUT", DATA / f"desc_history_{REGCOIL_COILSET_ID}.json")
    )
    t_start = time.perf_counter()

    log.info("Loading inputs from the dataset...")
    requirements = cached(
        REQUIREMENTS_ID, types.Requirements, lambda: data_utils.load_requirements_by_id(REQUIREMENTS_ID)
    )
    regcoil = cached(REGCOIL_COILSET_ID, types.Coilset, lambda: data_utils.load_coilset_by_id(REGCOIL_COILSET_ID))
    dataset_desc = cached(
        DATASET_DESC_COILSET_ID, types.Coilset, lambda: data_utils.load_coilset_by_id(DATASET_DESC_COILSET_ID)
    )
    wout = cached(
        VMECPP_WOUT_ID, vmec_utils.VmecppWOut, lambda: data_utils.load_vmecpp_wout_by_id(VMECPP_WOUT_ID)
    )
    eq = desc_utils.desc_equilibrium_from_vmecpp_wout(wout)  # as examples/run_desc.py
    eq_stored = desc_utils.desc_equilibrium_to_desc_object(
        cached(
            DESC_EQUILIBRIUM_ID,
            types.DescEquilibrium,
            lambda: data_utils.load_desc_equilibrium_by_id(DESC_EQUILIBRIUM_ID),
        )
    )
    geo = {k: float(v) for k, v in eq.compute(["a", "R0"]).items() if k in ("a", "R0")}
    geo_stored = {k: float(v) for k, v in eq_stored.compute(["a", "R0"]).items() if k in ("a", "R0")}
    minor_radius = geo["a"]

    settings = types.DescOptimizerSettings(maxiter=maxiter)
    log.info("Settings: %s", settings.model_dump())

    start = data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T(eq, regcoil)

    coilset_optimization_utils.Optimizer = RecordingOptimizer  # capture DESC's result dict
    log.info("Running CoilStellaration's DESC optimization (maxiter=%d)...", settings.maxiter)
    t_opt = time.perf_counter()
    desc_output = data_generation_tasks.optimize_coilset_using_desc(
        eq=eq, coilset=start, requirements=requirements, settings=settings
    )
    opt_wall = time.perf_counter() - t_opt
    cap = RecordingOptimizer.captured
    result = cap["result"]
    objective = cap["objective"]
    obj_length, obj_qflux = objective.objectives
    constr_cc, constr_cp, constr_kappa, constr_current = cap["constraints"]
    for c in cap["constraints"]:
        if not c.built:
            c.build(verbose=0)
    (desc_coilset,) = cap["things"]
    history = result["history"]
    log.info(
        "Done in %.0f s: nit=%s nfev=%s, %d recorded iterates, message=%s",
        opt_wall, result["nit"], result["nfev"], len(history), result["message"],
    )

    n = len(history)
    kept = sorted({int(i) for i in np.round(np.linspace(0, n - 1, min(MAX_KEPT, n)))})

    nfp, sym = int(start.n_field_periods), bool(start.is_stellarator_symmetric)
    work = copy.deepcopy(desc_coilset)
    steps = []
    for k in kept:
        params = history[k][0]
        work.params_dict = params
        cs = coilset_utils.coilstellaration_from_desc(work, n_field_periods=nfp, is_stellarator_symmetric=sym)
        length_term = float(obj_length.compute_scalar(params))
        qflux_term = float(obj_qflux.compute_scalar(params))
        cc = np.asarray(constr_cc.compute_unscaled(params))
        cp = np.asarray(constr_cp.compute_unscaled(params))
        kappa = np.asarray(constr_kappa.compute_unscaled(params))
        current_sum = np.asarray(constr_current.compute_unscaled(params))
        steps.append(
            {
                "step": k,
                "coilset": coilset_fields(cs),
                "objective": {
                    "total": length_term + qflux_term,
                    "length_term": length_term,
                    "quadratic_flux_term": qflux_term,
                },
                "coil_lengths_m": np.asarray(obj_length.compute_unscaled(params)).tolist(),
                "constraints": {
                    "min_coil_coil_distance_normalized": float(cc.min() / minor_radius),
                    "min_plasma_coil_distance_normalized": float(cp.min() / minor_radius),
                    "max_curvature_residual_m-2": float(kappa.max()),
                    "coil_coil_min_distance_m": cc.tolist(),
                    "plasma_coil_min_distance_m": cp.tolist(),
                    "curvature_residual_m-2": kappa.tolist(),
                    "sum_coil_current_A": current_sum.tolist(),
                },
                "metrics": requirement_metrics(eq_stored, cs),
            }
        )
        log.info(
            "step %d: objective %.4e (length %.3e, qflux %.3e), max field error %.4f",
            k, length_term + qflux_term, length_term, qflux_term, steps[-1]["metrics"]["max_normalized_field_error"],
        )

    # Final coilset as CoilStellaration stores it: currents rescaled to B_0 = 1 T
    # (examples/run_desc.py does this after the optimization).
    final_1t = data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T(eq, desc_output.coilset)
    final_metrics = requirement_metrics(eq_stored, final_1t)
    dataset_metrics = requirement_metrics(eq_stored, dataset_desc)
    start_metrics = steps[0]["metrics"]

    cmp_final = compare(final_1t, dataset_desc, minor_radius)
    cmp_start = compare(start, dataset_desc, minor_radius)
    sr = desc_output.desc_solve_results
    fe = (start_metrics["max_normalized_field_error"], final_metrics["max_normalized_field_error"],
          dataset_metrics["max_normalized_field_error"])
    h0, h1 = cmp_start["max_hausdorff_distance_normalized"], cmp_final["max_hausdorff_distance_normalized"]
    reached = bool(sr.success) and fe[1] <= 1.25 * fe[2]
    summary = (
        f"This re-run stopped after {sr.n_iterations} iterations (maxiter {maxiter}; CoilStellaration's "
        f"default is 500; solver message: '{sr.message}'). "
        + ("It reaches a coilset comparable to the dataset's. " if reached else
           "It does NOT reach the dataset's DESC coilset: it shows the start of the same optimization, "
           "not its end. ")
        + f"Max normalized field error: start {fe[0]:.4f}, re-run final {fe[1]:.4f}, dataset {fe[2]:.4f}. "
        f"Largest coil-shape distance from the dataset coilset (Hausdorff / minor radius): start {h0:.3f}, "
        f"re-run final {h1:.3f}."
    )
    log.info("%s", summary)

    lam = 10.0 ** float(requirements.desc_objective_lambda_log10)
    doc = {
        "provenance": {
            "script": "scientific-data/export_desc_history.py",
            "what": "A re-run of CoilStellaration's DESC coilset refinement for the curated row, "
            "recording the coilset after each accepted optimizer step. Not the dataset's own run: "
            "the dataset stores only its final coilset.",
            "coilstellaration_commit": COILSTELLARATION_COMMIT,
            "entry_point": "coilstellaration data_generation_tasks.optimize_coilset_using_desc -> "
            "coilset_optimization_utils.optimize_filamentary_coilset (Optimizer subclassed only to keep its result)",
            "desc_version": desc_version,
            "jax_version": jax.__version__,
            "jax_backend": jax.default_backend(),
            "dataset": data_utils.COILSTELLARATION_REPO,
            "dataset_revision": data_utils.COILSTELLARATION_REPO_REVISION,
            "boundary_dataset": data_utils.CONSTELLARATION_REPO,
            "boundary_dataset_revision": data_utils.CONSTELLARATION_REPO_REVISION,
            "ids": {
                "requirements_id": REQUIREMENTS_ID,
                "vmecpp_wout_id": VMECPP_WOUT_ID,
                "desc_equilibrium_id": DESC_EQUILIBRIUM_ID,
                "regcoil_coilset_id": REGCOIL_COILSET_ID,
                "dataset_desc_coilset_id": DATASET_DESC_COILSET_ID,
            },
            "history_source": "DESC Optimizer.optimize result['history'] (desc/optimize/optimizer.py), "
            "built from fmin_auglag's allx, which holds the initial point and the point after every "
            "accepted step (desc/optimize/aug_lagrangian.py). 'step' counts accepted steps; rejected "
            "trial steps are not recorded.",
            "subsampling": f"{len(kept)} of {n} recorded iterates, evenly spaced indices, first and last kept",
            "rounding": f"{SIG} significant digits",
            "optimizer_wall_time_s": opt_wall,
            "total_wall_time_s": None,  # filled below
            "exported_utc": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        },
        "settings": {
            "desc_optimizer_settings": settings.model_dump(),
            "settings_note": f"types.DescOptimizerSettings(maxiter={maxiter}); every other field at its "
            "default (coilstellaration c60811b types.py, where maxiter defaults to 500). The dataset does not record which settings generated it; examples/run_desc.py uses "
            "eval_grid 31x31, coil_grid_n 67, maxiter 10 as a demo.",
            "requirements": requirements.model_dump(mode="json"),
            "objective_lambda": lam,
            "x_scale": requirements.desc_x_scale_mode,
            "objective": "ObjectiveFunction([CoilLength(weight=0.1*lambda, normalize=True), "
            "QuadraticFlux(vacuum=True, weight=0.1*(1-lambda), normalize=True)]); scalar value = "
            "sum over terms of sum(weighted normalized residual^2)/2 (DESC compute_scalar)",
            "constraints": {
                "CoilSetMinDistance_lower_m": float(requirements.normalized_min_coil_to_coil_distance) * minor_radius,
                "PlasmaCoilSetMinDistance_lower_m": float(requirements.normalized_min_coil_plasma_distance) * minor_radius,
                "CoilCurvatureResidual_threshold_m-1": float(requirements.normalized_max_coil_curvature) / minor_radius,
                "FixSumCoilCurrent": "sum of coil currents fixed at its starting value",
            },
            "equilibrium_for_optimization": "desc_utils.desc_equilibrium_from_vmecpp_wout(wout "
            f"{VMECPP_WOUT_ID}), as examples/run_desc.py",
            "equilibrium_for_metrics": f"stored DESC equilibrium {DESC_EQUILIBRIUM_ID} (as benchmark scoring)",
            "equilibrium_geometry": {"from_wout": geo, "stored": geo_stored},
            "metrics_call": "metrics_utils_v2.evaluate_coilset_metrics defaults (surf_eval 80x80, coil_eval_n 200), "
            "reduced with data_utils.metrics_to_requirement_metrics",
            "start_coilset": f"REGCOIL coilset {REGCOIL_COILSET_ID} with currents rescaled so B_0 = 1 T "
            "(data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T). Step 0 is that coilset after "
            "optimize_filamentary_coilset's CoilSet.to_FourierXYZ(N=coil_fourier_order), i.e. refitted from "
            "the stored REGCOIL Fourier order to the requirement's order, so it differs slightly from the stored one.",
        },
        "minor_radius_m": minor_radius,
        "n_field_periods": nfp,
        "is_stellarator_symmetric": sym,
        "solve_results": desc_output.desc_solve_results.model_dump(),
        "n_recorded_iterates": n,
        "steps": steps,
        "final_coilset_B0_1T": coilset_fields(final_1t),
        "comparison_with_dataset": {
            "dataset_desc_coilset_id": DATASET_DESC_COILSET_ID,
            "note": "Re-run final coilset (currents rescaled to B_0 = 1 T, as stored in the dataset) vs "
            "the dataset's DESC coilset. Metrics for all three coilsets computed here with the same call.",
            "summary": summary,
            "coefficients_and_geometry": cmp_final,
            "warm_start_vs_dataset": cmp_start,
            "metrics": {
                "start_regcoil": start_metrics,
                "rerun_final": final_metrics,
                "dataset_desc": dataset_metrics,
            },
        },
    }
    doc["provenance"]["total_wall_time_s"] = time.perf_counter() - t_start
    doc = r(doc)
    out_path.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    log.info("wrote %s (%d bytes, %d steps)", out_path, out_path.stat().st_size, len(steps))


if __name__ == "__main__":
    main()
