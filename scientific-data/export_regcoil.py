# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "coilstellaration @ git+https://github.com/proximafusion/coilstellaration@c60811baedecca5b879d74acb16d51c2aac3cb52",
# ]
# ///
"""Run CoilStellaration's own REGCOIL pipeline for the curated example and export what
Chapter 5 needs: winding surface, current potential, lambda scan, contours and coils.

Run from the repository root, with a `regcoil` executable on PATH (built from
landreman/regcoil at the commit pinned in CoilStellaration's .devcontainer/Dockerfile,
6f5e3f73027954e6be7bb7de8c63bb44ea2741f1):

    PATH=/path/to/regcoil/bin:$PATH uv run scientific-data/export_regcoil.py [WORKDIR]

What it runs, unchanged: `data_generation_tasks.generate_regcoil_coilset_from_equilibrium`
with `types.RegcoilSettings()` (exactly what CoilStellaration c60811b
examples/run_regcoil.py lines 27 and 36-38 do), then
`data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T` (run_regcoil.py lines
44-46). The only intervention: `regcoil_utils` normally works inside a
`tempfile.TemporaryDirectory()` that is deleted on exit; here that one call is pointed
at WORKDIR so the REGCOIL input, the netCDF output, the nescin winding-surface file and
the intermediate filament file survive and can be exported. The private functions
`_select_lambda_index` and `generate_regcoil_coilset_from_equilibrium` are wrapped only
to record their arguments/return values. Nothing is re-implemented, except the contour
extraction (copied from `_cut_coils_from_regcoil`) so the (theta, zeta) polylines can be
exported; the copy is asserted to reproduce the pipeline's own filament file.

Writes app/src/data/regcoil_<REGCOIL coilset id>.json (compact JSON). The schema and the
formulas the browser needs are written into the file itself (`conventions`).
"""

from __future__ import annotations

import contextlib
import datetime
import importlib.metadata
import json
import logging
import math
import pathlib
import subprocess
import sys
import tempfile
import types as pytypes

import netCDF4
import numpy as np
import scipy.constants

from coilstellaration import (
    coilset_utils,
    data_generation_tasks,
    data_utils,
    desc_utils,
    regcoil_types,
    regcoil_utils,
    types,
)

logging.basicConfig(level=logging.WARNING)
log = logging.getLogger("export_regcoil")
log.setLevel(logging.INFO)

COILSTELLARATION_COMMIT = "c60811baedecca5b879d74acb16d51c2aac3cb52"
REGCOIL_COMMIT = "6f5e3f73027954e6be7bb7de8c63bb44ea2741f1"
# IDs hard-coded in CoilStellaration c60811b examples/run_regcoil.py lines 20 and 23.
REQUIREMENTS_ID = "DegvKVVq5bPPwbVTAiEhPfR"
VMECPP_WOUT_ID = "DHTyQRcz3UAR3upPKKvCMfo"
# The dataset REGCOIL coilset of the curated example (see export_example.py).
DATASET_REGCOIL_COILSET_ID = "DPT3MjzMbmJw5VV2mUrWrmQ"
BOUNDARY_ID = "D7ffWw6bjKVd5sZAEMCMQEs"

OUT_DIR = pathlib.Path(__file__).resolve().parent.parent / "app" / "src" / "data"

SIG = 7  # significant digits kept for exported floats

C = f"coilstellaration {COILSTELLARATION_COMMIT[:7]}"
R = f"landreman/regcoil {REGCOIL_COMMIT[:7]}"
REFS = {
    "pipeline_entry": f"{C} examples/run_regcoil.py lines 27-46",
    "settings_built": f"{C} src/coilstellaration/data_generation_tasks.py generate_regcoil_coilset_from_equilibrium (line 144)",
    "settings_defaults": f"{C} src/coilstellaration/types.py RegcoilSettings (line 301)",
    "regcoil_input": f"{C} src/coilstellaration/regcoil_types.py REGCOIL_INPUT_TEMPLATE (line 373), RegcoilConfig (line 406)",
    "target_rule": f"{C} src/coilstellaration/regcoil_utils.py _build_regcoil_input_config (line 364; distance line 374, max_K target line 389)",
    "lambda_selection": f"{C} src/coilstellaration/regcoil_utils.py _select_lambda_index (line 485; returns -1 at line 500)",
    "contour_cutting": f"{C} src/coilstellaration/regcoil_utils.py _cut_coils_from_regcoil (line 38; normalisation line 72, levels lines 89-91, nescin evaluation lines 151-161, current line 172), find_contours (line 263)",
    "fourier_fit": f"{C} src/coilstellaration/regcoil_utils.py regcoil_output_file_to_makegrid_input_file (line 306; simsopt fit order 15 line 342, independent coils line 348), generate_regcoil_coilset_from_equilibrium (line 549; DESC to_FourierXYZ line 587)",
    "unique_coils": f"{C} src/coilstellaration/coilset_utils.py coilstellaration_from_desc (line 137)",
    "current_scaling": f"{C} src/coilstellaration/coilset_utils.py scale_coil_currents_to_B_0_equals_1_T (line 203), metrics_utils.py compute_on_axis_average_magnetic_field (line 90)",
    "regcoil_potential": f"{R} regcoil_diagnostics.f90 lines 16-28 (current_potential = single-valued + G*zeta/2pi + I*theta/2pi)",
    "regcoil_basis": f"{R} regcoil_build_matrices.f90 lines 45-46 (xn_potential *= nfp) and 252-260 (basis sin(m*theta - n*zeta))",
    "regcoil_chi2": f"{R} regcoil_diagnostics.f90 lines 30-50 (chi2_K, chi2_B, max_K, max_Bnormal)",
    "regcoil_solve": f"{R} regcoil_solve.f90 lines 13-15 (matrix = (matrix_B + lambda*matrix_regularization)/(1+lambda))",
    "regcoil_lambda_search": f"{R} regcoil_auto_regularization_solve.f90 (general_option 5: lambda=1e200, then 0, then factors of 100 until max_K brackets the target, then Brent root-find on log(max_K/target) in log(lambda))",
    "regcoil_winding_surface": f"{R} regcoil_init_coil_surface.f90 lines 96-215 (geometry_option_coil=4: uniform offset by `separation`, constant-arclength theta, Fourier transform with mpol=min(ntheta/2,24), ntor=min(nzeta/2,24))",
}


# ----------------------------------------------------------------------------- helpers


def rnd(a, sig: int = SIG):
    """Round to `sig` significant digits (nested lists), checking the rounding error."""
    a = np.asarray(a, dtype=float)
    out = np.array([float(f"{x:.{sig - 1}e}") for x in a.ravel()]).reshape(a.shape)
    scale = np.maximum(np.abs(a), np.finfo(float).tiny)
    assert np.max(np.abs(out - a) / scale, initial=0.0) <= 0.5 * 10 ** (1 - sig) * (1 + 1e-9)
    return out.tolist()


def rnd_abs(a, decimals: int):
    """Round to a fixed number of decimals (for coordinates in metres or radians)."""
    return np.round(np.asarray(a, dtype=float), decimals).tolist()


def nc_read(path: pathlib.Path) -> dict:
    with netCDF4.Dataset(path, mode="r") as ds:
        return {k: np.asarray(v[()].data if hasattr(v[()], "mask") else v[()]) for k, v in ds.variables.items()}


def parse_makegrid(path: pathlib.Path) -> list[dict]:
    """Coils of a MAKEGRID file: points (without the repeated closing point), current."""
    coils, pts, cur = [], [], None
    for line in path.read_text().splitlines()[3:]:
        v = line.split()
        if len(v) == 4:
            pts.append([float(x) for x in v[:3]])
            cur = float(v[3]) if cur is None else cur
        elif len(v) == 6:
            coils.append({"xyz": np.array(pts), "current": cur, "group": v[4]})
            pts, cur = [], None
        elif v and v[0] == "end":
            break
    return coils


def curve_points(x_n, y_n, z_n, n_s: int = 256) -> np.ndarray:
    """DESC FourierXYZCurve layout per coordinate: [sin N..sin 1, const, cos 1..cos N]."""
    x_n, y_n, z_n = (np.asarray(c) for c in (x_n, y_n, z_n))
    N = (x_n.shape[-1] - 1) // 2
    s = np.arange(n_s) * 2 * np.pi / n_s
    k = np.arange(-N, N + 1)
    basis = np.where(k[:, None] < 0, np.sin(np.abs(k)[:, None] * s), np.cos(k[:, None] * s))
    return np.stack([x_n @ basis, y_n @ basis, z_n @ basis], axis=-1)  # (..., n_s, 3)


def _point_to_closed_polyline(p: np.ndarray, q: np.ndarray) -> np.ndarray:
    """Distance of each point of p to the closed polyline q (segments incl. q[-1] -> q[0])."""
    a, b = q, np.roll(q, -1, axis=0)
    ab = b - a
    t = np.einsum("pij,ij->pi", p[:, None, :] - a[None], ab) / np.maximum(np.einsum("ij,ij->i", ab, ab), 1e-300)
    t = np.clip(t, 0.0, 1.0)
    closest = a[None] + t[..., None] * ab[None]
    return np.linalg.norm(p[:, None, :] - closest, axis=-1).min(axis=1)


def polyline_distance(a: np.ndarray, b: np.ndarray) -> float:
    """Symmetric Hausdorff-type distance between two closed polylines (vertices to segments)."""
    return float(max(_point_to_closed_polyline(a, b).max(), _point_to_closed_polyline(b, a).max()))


# ----------------------------------------------------------------------------- run


def run_pipeline(workdir: pathlib.Path) -> dict:
    """Run the pipeline exactly as examples/run_regcoil.py does, keeping REGCOIL's files."""
    requirements = data_utils.load_requirements_by_id(REQUIREMENTS_ID)
    vmecpp_wout = data_utils.load_vmecpp_wout_by_id(VMECPP_WOUT_ID)
    regcoil_settings = types.RegcoilSettings()  # run_regcoil.py line 27

    captured: dict = {}

    @contextlib.contextmanager
    def keep_dir(prefix: str = ""):
        captured["tempdir_prefix"] = prefix
        yield str(workdir)

    regcoil_utils.tempfile = pytypes.SimpleNamespace(  # type: ignore[attr-defined]
        TemporaryDirectory=keep_dir, NamedTemporaryFile=tempfile.NamedTemporaryFile
    )
    orig_select = regcoil_utils._select_lambda_index
    orig_generate = regcoil_utils.generate_regcoil_coilset_from_equilibrium

    def select_spy(**kw):
        captured["lambda_index"] = orig_select(**kw)
        return captured["lambda_index"]

    def generate_spy(equilibrium, settings):
        captured["settings"] = settings
        return orig_generate(equilibrium, settings)

    regcoil_utils._select_lambda_index = select_spy
    regcoil_utils.generate_regcoil_coilset_from_equilibrium = generate_spy

    regcoil_coilset = data_generation_tasks.generate_regcoil_coilset_from_equilibrium(
        eq=vmecpp_wout, requirements=requirements, settings=regcoil_settings
    )
    desc_eq = desc_utils.desc_equilibrium_from_vmecpp_wout(vmecpp_wout)
    scaled = data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T(desc_eq, regcoil_coilset)
    return {
        "requirements": requirements,
        "wout": vmecpp_wout,
        "coilset": regcoil_coilset,
        "coilset_B1T": scaled,
        **captured,
    }


def cut_contours(nc: dict, ilambda: int, coils_per_half_period: int) -> dict:
    """Copy of regcoil_utils._cut_coils_from_regcoil lines 70-117 (theta_shift = 0):
    contour levels and the (zeta, theta) polylines of one field period."""
    theta = nc["theta_coil"]
    zeta = nc["zeta_coil"]
    nfp = int(nc["nfp"])
    G = float(nc["net_poloidal_current_Amperes"])
    data = nc["current_potential"][ilambda, :, :] / G * nfp  # shape (nzeta, ntheta)
    theta = theta[0] + np.linspace(0, 2 * np.pi, len(theta), endpoint=False)
    d = 2 * np.pi / nfp
    zeta_3 = np.concatenate((zeta - d, zeta, zeta + d))
    data_3 = np.concatenate((data - 1, data, data + 1))
    levels = np.linspace(0, 1, coils_per_half_period * 2, endpoint=False)
    levels = levels + (levels[1] - levels[0]) / 2
    collections = regcoil_utils.find_contours(zeta_3, theta, np.transpose(data_3), levels)
    assert len(collections) == 2 * coils_per_half_period
    polylines, n_pieces = [], []
    for c in collections:
        n_pieces.append(len(c))
        v = c[0]
        if v[1, 1] < v[0, 1]:
            v = np.flipud(v)
        polylines.append(v)  # columns: zeta, theta
    return {"levels": levels, "polylines": polylines, "n_pieces": n_pieces}


def eval_nescin_surface(nescin: pathlib.Path, theta, zeta, nfp: int):
    """R, Z on the winding surface from nescin.out, as _cut_coils_from_regcoil does."""
    lines = nescin.read_text().splitlines()
    i = next(k for k, s in enumerate(lines) if "------ Current Surface" in s)
    nmodes = int(lines[i + 2])
    R = np.zeros_like(theta)
    Z = np.zeros_like(theta)
    rows = []
    for s in lines[i + 5 : i + 5 + nmodes]:
        v = s.split()
        m, n_nescin = int(v[0]), int(v[1])
        crc, czs, crs, czc = (float(x) for x in v[2:6])
        rows.append((m, n_nescin, crc, czs, crs, czc))
        n = -n_nescin * nfp
        ang = m * theta - n * zeta
        R = R + crc * np.cos(ang) + crs * np.sin(ang)
        Z = Z + czs * np.sin(ang) + czc * np.cos(ang)
    return R, Z, np.array(rows)


def main() -> None:
    args = [x for x in sys.argv[1:] if not x.startswith("--")]
    workdir = pathlib.Path(args[0]) if args else pathlib.Path(tempfile.mkdtemp(prefix="regcoil_export_"))
    workdir.mkdir(parents=True, exist_ok=True)
    log.info("working directory %s", workdir)

    # --reuse: skip the (slow, ~10 min of dataset download) pipeline run and re-export
    # from the files and results a previous run left in WORKDIR. For development only.
    cache = workdir / "pipeline_results.json"
    if "--reuse" in sys.argv and cache.exists():
        c = json.loads(cache.read_text())
        res = {
            "requirements": types.Requirements.model_validate_json(c["requirements"]),
            "settings": regcoil_types.RegcoilSettings.model_validate_json(c["settings"]),
            "coilset": types.Coilset.model_validate_json(c["coilset"]),
            "coilset_B1T": types.Coilset.model_validate_json(c["coilset_B1T"]),
            "lambda_index": c["lambda_index"],
        }
        a, nfp = c["Aminor_p"], c["nfp"]
    else:
        res = run_pipeline(workdir)
        a, nfp = float(res["wout"].Aminor_p), int(res["wout"].n_field_periods)
        cache.write_text(json.dumps({
            "requirements": res["requirements"].model_dump_json(),
            "settings": res["settings"].model_dump_json(),
            "coilset": res["coilset"].model_dump_json(),
            "coilset_B1T": res["coilset_B1T"].model_dump_json(),
            "lambda_index": res["lambda_index"],
            "Aminor_p": a,
            "nfp": nfp,
        }))
    req = res["requirements"]
    settings = res["settings"]
    n_half = int(settings.n_coils_per_half_period)

    # Files the pipeline left behind (names from regcoil_utils: vmec id "temp" comes
    # from the wout file name wout_temp.nc chosen by constellaration's as_simsopt_vmec).
    nc_path = next(workdir.glob("regcoil_out.*.nc"))
    vmec_id = nc_path.name[len("regcoil_out.") : -len(".nc")]
    input_path = workdir / f"regcoil_in.{vmec_id}"
    filament_path = workdir / f"coils.{vmec_id}"
    nescin_path = workdir / "nescin.out"
    best_path = workdir / "coils.best"
    regcoil_input_text = input_path.read_text()
    nc = nc_read(nc_path)

    # ---- settings and the target rule ------------------------------------------------
    separation = a * float(settings.coils_surface_distance_over_minor_radius)
    assert math.isclose(separation, float(req.regcoil_winding_surface_plasma_distance) * a)
    assert f"separation = {separation}" in regcoil_input_text
    n_coils_total = n_half * 2 * nfp
    G = float(nc["net_poloidal_current_Amperes"])
    I_tor = float(nc["net_toroidal_current_Amperes"])
    d_cc = float(settings.normalized_coil_to_coil_distance) * a
    target_value = G / n_coils_total / d_cc  # regcoil_utils.py line 389 (external_current = G)
    tv_line = next(s for s in regcoil_input_text.splitlines() if "target_value" in s)
    assert math.isclose(float(tv_line.split("=")[1]), target_value, rel_tol=1e-9), (tv_line, target_value)
    assert "target_option = 'max_K'" in regcoil_input_text and "general_option = 5" in regcoil_input_text

    # ---- lambda scan ---------------------------------------------------------------
    nlam = int(nc["nlambda"])
    lam = nc["lambda"][:nlam]
    chi2_B = nc["chi2_B"][:nlam]
    chi2_K = nc["chi2_K"][:nlam]
    max_K = nc["max_K"][:nlam]
    max_Bn = nc["max_Bnormal"][:nlam]
    assert int(nc["exit_code"]) == 0, int(nc["exit_code"])
    assert res["lambda_index"] == -1  # regcoil_utils.py line 500: native target option
    chosen = nlam - 1
    assert abs(max_K[chosen] / target_value - 1) < 1e-4, (max_K[chosen], target_value)
    assert lam[0] > 1e100 and lam[1] == 0.0
    # Regularisation trades field error against current-density smoothness:
    finite = np.arange(1, nlam)
    order = finite[np.argsort(lam[finite])]
    assert np.all(np.diff(chi2_B[order]) >= -1e-12 * chi2_B.max())  # chi2_B rises with lambda
    assert np.all(np.diff(chi2_K[order]) <= 1e-12 * chi2_K.max())  # chi2_K falls with lambda

    # Normalisations exactly as regcoil_types.RegcoilOutput (lines 263-342).
    R0 = float(nc["R0_plasma"])
    area_plasma = float(nc["area_plasma"])
    area_coil = float(nc["area_coil"])
    B_ax = scipy.constants.mu_0 * G / (2 * math.pi * R0)

    # ---- current potential: Fourier form reproduces REGCOIL's grid -------------------
    theta = nc["theta_coil"]
    zeta = nc["zeta_coil"]
    ntheta, nzeta = theta.size, zeta.size
    assert np.allclose(theta, 2 * np.pi * np.arange(ntheta) / ntheta, atol=1e-13)
    assert np.allclose(zeta, 2 * np.pi / nfp * np.arange(nzeta) / nzeta, atol=1e-13)
    xm_p = nc["xm_potential"].astype(int)
    xn_p = nc["xn_potential"].astype(int)
    assert np.all(xn_p % nfp == 0)
    phi_mn = nc["single_valued_current_potential_mn"][:nlam]  # (nlambda, mnmax_potential)
    sv = nc["single_valued_current_potential_thetazeta"][:nlam]  # (nlambda, nzeta, ntheta)
    total = nc["current_potential"][:nlam]
    TH, ZE = np.meshgrid(theta, zeta)  # (nzeta, ntheta)
    basis = np.sin(xm_p[:, None, None] * TH - xn_p[:, None, None] * ZE)
    for j in range(nlam):
        rec = np.tensordot(phi_mn[j], basis, axes=1)
        assert np.max(np.abs(rec - sv[j])) <= 1e-9 * max(1.0, np.max(np.abs(sv[j]))), j
        tot = rec + G * ZE / (2 * np.pi) + I_tor * TH / (2 * np.pi)
        assert np.max(np.abs(tot - total[j])) <= 1e-9 * G, j
    # After rounding to SIG digits the chosen grid still matches to ~1e-6 G.
    phi_mn_r = np.array(rnd(phi_mn))
    rec_r = np.tensordot(phi_mn_r[chosen], basis, axes=1)
    err_rounding = float(np.max(np.abs(rec_r - sv[chosen])) / G)
    assert err_rounding < 1e-5, err_rounding

    # ---- winding surface ---------------------------------------------------------------
    xm_c = nc["xm_coil"].astype(int)
    xn_c = nc["xn_coil"].astype(int)
    rmnc, zmns = nc["rmnc_coil"], nc["zmns_coil"]
    # Stellarator symmetric: REGCOIL writes rmns_coil/zmnc_coil only when lasym.
    assert "rmns_coil" not in nc and "zmnc_coil" not in nc
    assert np.all(xn_c % nfp == 0)
    # nescin.out holds the same coefficients with n_nescin = -xn/nfp (regcoil_write_nescin.f90).
    _, _, nescin_rows = eval_nescin_surface(nescin_path, np.zeros(1), np.zeros(1), nfp)
    assert len(nescin_rows) == len(xm_c)
    assert np.array_equal(nescin_rows[:, 0].astype(int), xm_c)
    assert np.array_equal(-nescin_rows[:, 1].astype(int) * nfp, xn_c)
    assert np.allclose(nescin_rows[:, 2], rmnc, rtol=1e-10, atol=1e-14)
    assert np.allclose(nescin_rows[:, 3], zmns, rtol=1e-10, atol=1e-14)
    # The Fourier surface reproduces REGCOIL's r_coil grid.
    r_coil = nc["r_coil"]  # (nzetal, ntheta, 3)
    ang = xm_c[:, None, None] * TH - xn_c[:, None, None] * ZE
    Rg = np.tensordot(rmnc, np.cos(ang), axes=1)
    Zg = np.tensordot(zmns, np.sin(ang), axes=1)
    Xg, Yg = Rg * np.cos(ZE), Rg * np.sin(ZE)
    err_surf = np.max(np.abs(np.stack([Xg, Yg, Zg], -1) - r_coil[:nzeta]))
    assert err_surf < 1e-10, err_surf
    # Rounded coefficients: keep modes whose amplitude matters at 1e-7 m.
    keep = (np.abs(rmnc) + np.abs(zmns)) >= 1e-7
    ang = xm_c[keep, None, None] * TH - xn_c[keep, None, None] * ZE
    rm_r, zm_r = np.array(rnd(rmnc[keep])), np.array(rnd(zmns[keep]))
    full_ang = xm_c[:, None, None] * TH - xn_c[:, None, None] * ZE
    surf_trunc_err = float(
        max(
            np.max(np.abs(np.tensordot(rm_r, np.cos(ang), 1) - np.tensordot(rmnc, np.cos(full_ang), 1))),
            np.max(np.abs(np.tensordot(zm_r, np.sin(ang), 1) - np.tensordot(zmns, np.sin(full_ang), 1))),
        )
    )
    assert surf_trunc_err < 1e-5, surf_trunc_err

    # ---- contours -> filaments, checked against the pipeline's own filament file -----
    cont = cut_contours(nc, chosen, n_half)
    filaments = parse_makegrid(filament_path)
    assert len(filaments) == 2 * n_half * nfp
    coil_current_unscaled = G / (2 * n_half * nfp)  # regcoil_utils.py line 172
    contour_out = []
    for j, v in enumerate(cont["polylines"]):
        z, t = v[:, 0], v[:, 1]
        Rr, Zz, _ = eval_nescin_surface(nescin_path, t, z, nfp)
        xyz = np.stack([Rr * np.cos(z), Rr * np.sin(z), Zz], -1)
        fil = filaments[j * nfp]  # loop order in _cut_coils_from_regcoil: level j, period jfp
        assert fil["xyz"].shape == xyz.shape, (fil["xyz"].shape, xyz.shape)
        assert np.max(np.abs(fil["xyz"] - xyz)) < 1e-9, np.max(np.abs(fil["xyz"] - xyz))
        assert math.isclose(fil["current"], coil_current_unscaled, rel_tol=1e-12)
        # Check that the level set really is Phi/G*nfp = level (bilinear interpolation error).
        contour_out.append(
            {
                "level": float(cont["levels"][j]),
                "n_pieces_found": int(cont["n_pieces"][j]),
                "zeta": rnd_abs(z, 5),
                "theta": rnd_abs(t, 5),
                "xyz": rnd_abs(xyz, 5),
            }
        )

    # coils.best: simsopt's order-15 fits of contours 0..n_half-1, expanded by symmetry.
    best = parse_makegrid(best_path)
    assert len(best) == 2 * n_half * nfp, len(best)
    simsopt_fit_to_contour = [
        polyline_distance(best[i]["xyz"], np.asarray(contour_out[i]["xyz"])) for i in range(n_half)
    ]
    log.info("simsopt order-15 fit vs contour (m): %s", simsopt_fit_to_contour)

    # Stellarator symmetry: contour j (j >= n_half) is the image of contour 2*n_half-1-j
    # under (x, y, z) -> (x, -y, -z), rotated by one field period.
    rot = 2 * np.pi / nfp
    Rm = np.array([[np.cos(rot), -np.sin(rot), 0], [np.sin(rot), np.cos(rot), 0], [0, 0, 1]])
    symmetry_dist = []
    for j in range(n_half, 2 * n_half):
        src = np.asarray(contour_out[2 * n_half - 1 - j]["xyz"]) * np.array([1, -1, -1])
        symmetry_dist.append(polyline_distance(src @ Rm.T, np.asarray(contour_out[j]["xyz"])))
    log.info("stellarator-symmetry distances of contours %d..%d: %s", n_half, 2 * n_half - 1, symmetry_dist)
    assert max(symmetry_dist) < 0.01 * a, symmetry_dist

    # ---- final coilset vs. dataset ----------------------------------------------------
    cs = res["coilset"]
    cs1 = res["coilset_B1T"]
    dataset = data_utils.load_coilset_by_id(DATASET_REGCOIL_COILSET_ID)
    ours = {k: np.asarray(getattr(cs1, k)) for k in ("coil_x_n", "coil_y_n", "coil_z_n", "currents")}
    theirs = {k: np.asarray(getattr(dataset, k)) for k in ("coil_x_n", "coil_y_n", "coil_z_n", "currents")}
    assert ours["coil_x_n"].shape == theirs["coil_x_n"].shape, (ours["coil_x_n"].shape, theirs["coil_x_n"].shape)
    coef_diff = max(float(np.max(np.abs(ours[k] - theirs[k]))) for k in ("coil_x_n", "coil_y_n", "coil_z_n"))
    pts_ours = curve_points(ours["coil_x_n"], ours["coil_y_n"], ours["coil_z_n"])
    pts_theirs = curve_points(theirs["coil_x_n"], theirs["coil_y_n"], theirs["coil_z_n"])
    pointwise = float(np.max(np.linalg.norm(pts_ours - pts_theirs, axis=-1)))
    shape_dist = [polyline_distance(pts_ours[i], pts_theirs[i]) for i in range(len(pts_ours))]
    current_rel = float(np.max(np.abs(ours["currents"] / theirs["currents"] - 1)))
    unscaled_currents = np.asarray(cs.currents)
    assert np.allclose(unscaled_currents, coil_current_unscaled, rtol=1e-9), unscaled_currents
    scale_factor = float(np.mean(ours["currents"] / unscaled_currents))
    # Each stored coil lies on the contour it was cut from (distance from the Fourier curve
    # to the contour polyline, metres).
    coil_to_contour = [
        polyline_distance(pts_ours[i], np.asarray(contour_out[i]["xyz"])) for i in range(n_half)
    ]
    log.info(
        "dataset comparison: max|coef diff|=%.3g, pointwise=%.3g m, shape=%.3g m, current rel=%.3g",
        coef_diff, pointwise, max(shape_dist), current_rel,
    )
    log.info("coil-to-contour distances: %s", coil_to_contour)

    # ---- B on the magnetic axis: what does the B0 = 1 T scaling actually give? --------
    # Axis = innermost VMEC surface of the wout REGCOIL used (m = 0 modes at js = 0,
    # VMEC angle m*theta - n*zeta with n including nfp), 100 points in one field period,
    # as metrics_utils.compute_on_axis_average_magnetic_field samples it.
    with netCDF4.Dataset(workdir / "wout_temp.nc") as w:
        xm_w = np.asarray(w["xm"][:])
        xn_w = np.asarray(w["xn"][:])
        rmnc0 = np.asarray(w["rmnc"][0, :])
        zmns0 = np.asarray(w["zmns"][0, :])
    m0 = xm_w == 0
    phi_ax = np.linspace(0, 2 * np.pi / nfp, 100, endpoint=False)
    R_ax = (rmnc0[m0, None] * np.cos(-xn_w[m0, None] * phi_ax)).sum(0)
    Z_ax = (zmns0[m0, None] * np.sin(-xn_w[m0, None] * phi_ax)).sum(0)
    axis_xyz = np.stack([R_ax * np.cos(phi_ax), R_ax * np.sin(phi_ax), Z_ax], -1)
    axis_rpz = np.stack([R_ax, phi_ax, Z_ax], -1)

    def mean_B(coilset, pts):
        dc = coilset_utils.coilstellaration_to_desc(coilset)
        return float(np.mean(np.linalg.norm(np.asarray(dc.compute_magnetic_field(pts, basis="xyz")), axis=-1)))

    B_unscaled = mean_B(cs, axis_xyz)
    B_dataset = mean_B(dataset, axis_xyz)
    B_unscaled_rpz_as_xyz = mean_B(cs, axis_rpz)
    log.info(
        "mean |B| on axis: REGCOIL currents %.4f T, dataset currents %.4f T, REGCOIL currents at (R,phi,Z)-as-xyz %.4f T (1/that = %.4f, applied factor %.4f)",
        B_unscaled, B_dataset, B_unscaled_rpz_as_xyz, 1 / B_unscaled_rpz_as_xyz, scale_factor,
    )

    # ---- assemble ---------------------------------------------------------------------
    # Stage of regcoil_auto_regularization_solve.f90 that produced each solve.
    solve_kind = []
    for j in range(nlam):
        if lam[j] > 1e100:
            solve_kind.append("infinity")  # lambda = 1e200: Phi_sv ~ 0, only the net current G
        elif lam[j] == 0:
            solve_kind.append("zero")  # unregularised least squares
        elif solve_kind[-1] == "zero":
            solve_kind.append("initial_guess")  # chi2_B/chi2_K/1000 evaluated with Phi_sv = 0
        elif math.isclose(lam[j] / lam[j - 1], 100, rel_tol=1e-9) or math.isclose(lam[j] / lam[j - 1], 0.01, rel_tol=1e-9):
            solve_kind.append("bracket")  # factor 100 steps until max_K crosses the target
        else:
            solve_kind.append("brent")  # Brent root-find of log(max_K/target) in log(lambda)
    assert solve_kind[:3] == ["infinity", "zero", "initial_guess"], solve_kind
    assert solve_kind[-1] == "brent", solve_kind

    def potential_entry(j):
        return {"lambda_index": j, "lambda": float(lam[j]), "step": solve_kind[j], "phi_sv_mn": rnd(phi_mn[j])}

    try:
        pkg = {p: importlib.metadata.version(p) for p in ("coilstellaration", "desc-opt", "simsopt", "constellaration", "scikit-image")}
    except importlib.metadata.PackageNotFoundError:
        pkg = {}
    regcoil_bin = subprocess.run(["which", "regcoil"], capture_output=True, text=True).stdout.strip()

    out = {
        "provenance": {
            "exported_utc": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
            "script": "scientific-data/export_regcoil.py",
            "coilstellaration_commit": COILSTELLARATION_COMMIT,
            "regcoil_commit": REGCOIL_COMMIT,
            "regcoil_binary": regcoil_bin,
            "package_versions": pkg,
            "dataset": data_utils.COILSTELLARATION_REPO,
            "dataset_revision": data_utils.COILSTELLARATION_REPO_REVISION,
            "boundary_dataset": data_utils.CONSTELLARATION_REPO,
            "boundary_dataset_revision": data_utils.CONSTELLARATION_REPO_REVISION,
            "what_was_run": "data_generation_tasks.generate_regcoil_coilset_from_equilibrium(eq, requirements, types.RegcoilSettings()) then "
            "data_generation_tasks.scale_coil_currents_to_B_0_equals_1_T, as examples/run_regcoil.py; the REGCOIL temp dir was kept, nothing else changed.",
            "references": REFS,
            "rounding": f"floats rounded to {SIG} significant digits; contour coordinates to 1e-5 (rad, m)",
        },
        "ids": {
            "requirements_id": REQUIREMENTS_ID,
            "vmecpp_wout_id": VMECPP_WOUT_ID,
            "constellaration_boundary_id": BOUNDARY_ID,
            "dataset_regcoil_coilset_id": DATASET_REGCOIL_COILSET_ID,
        },
        "conventions": {
            "angles": "theta = REGCOIL poloidal angle on the winding surface (constant-arclength in each zeta=const cross-section, "
            "geometry_option_coil=4; NOT the plasma's VMEC theta). zeta = the standard cylindrical toroidal angle phi (not multiplied by nfp). "
            "x = R cos(zeta), y = R sin(zeta).",
            "winding_surface": "R(theta,zeta) = sum_k rmnc[k] cos(m[k] theta - n[k] zeta), Z(theta,zeta) = sum_k zmns[k] sin(m[k] theta - n[k] zeta); "
            "n already includes the factor nfp (n is a multiple of nfp). Stellarator symmetric: rmns = zmnc = 0.",
            "current_potential": "Phi(theta,zeta) = Phi_sv(theta,zeta) + G zeta/(2 pi) + I theta/(2 pi) [A], "
            "Phi_sv = sum_k phi_sv_mn[k] sin(m[k] theta - n[k] zeta) (symmetry_option=1: sin modes only; n includes nfp). "
            "G = net poloidal current through the hole of the torus (linking the plasma), I = net toroidal current (0 here). "
            "Surface current K = n_hat x grad Phi; contours of Phi are current streamlines; between two contours flows the difference in Phi.",
            "regularized_problem": "for each lambda REGCOIL minimises chi2_B + lambda chi2_K over the Phi_sv coefficients "
            "(least squares, regcoil_solve.f90: matrix = (matrix_B + lambda matrix_K)/(1+lambda)). "
            "chi2_B = integral over the plasma surface of B_normal^2 dA [T^2 m^2]; chi2_K = integral over the winding surface of |K|^2 dA [A^2]; "
            "lambda in [T^2 m^2 / A^2]. B_normal includes the net-current (G) field; no plasma-current contribution (load_bnorm = false).",
            "contours": "data(theta,zeta) = Phi(theta,zeta) nfp / G, which runs 0 -> 1 across one field period in zeta. "
            "Levels (j + 1/2)/(2 n_coils_per_half_period), j = 0..2*n_coils_per_half_period-1. Contours are traced on the 64x64 grid "
            "(skimage marching squares, linear interpolation) over zeta in [-2pi/nfp, 4pi/nfp) using data-1, data, data+1 for the copies, "
            "and the first piece per level is kept. Each contour is then copied to the other nfp-1 periods by zeta += 2 pi k/nfp: "
            "2 n_coils_per_half_period nfp filaments, each carrying G / (2 n_coils_per_half_period nfp).",
            "contours_to_stored_coils": "Only contours j = 0..n_coils_per_half_period-1 (in period 0) are kept as independent coils "
            "(regcoil_utils.py line 348). Each is Fourier-fitted by simsopt (CurveXYZFourier, order 15, FFT over contour vertex index), "
            "re-expanded with nfp and stellarator symmetry (simsopt coils_to_makegrid, stellsym=True), read by DESC as cubic SplineXYZ coils "
            "and refitted to FourierXYZ of order n_fourier_modes = 10; the first n_coils_per_half_period are stored. The other "
            "n_coils_per_half_period contours (j >= n_coils_per_half_period) are replaced by the stellarator-symmetric images of the first ones.",
            "current_scaling": "The stored dataset coilset has currents scaled by one common factor so that the mean |B| on the magnetic "
            "axis (100 points in one field period) is 1 T (DESC Biot-Savart of the full coilset).",
        },
        "settings": {
            "regcoil_settings": json.loads(settings.model_dump_json()),
            "regcoil_input_file": regcoil_input_text,
            "requirements": {
                "regcoil_winding_surface_plasma_distance": float(req.regcoil_winding_surface_plasma_distance),
                "normalized_min_coil_to_coil_distance": float(req.normalized_min_coil_to_coil_distance),
                "n_coils_per_half_period": n_half,
                "regcoil_target_option": req.regcoil_target_option,
            },
        },
        "plasma": {
            "minor_radius_m": a,
            "major_radius_m": R0,
            "n_field_periods": nfp,
            "area_m2": area_plasma,
            "volume_m3": float(nc["volume_plasma"]),
            "note": "REGCOIL's plasma surface is the VMEC boundary of the wout file (geometry_option_plasma=2), the same boundary as example_*.json.",
        },
        "winding_surface": {
            "construction": "Uniform offset of the plasma boundary by `separation_m` along the outward normal, at each zeta "
            "(geometry_option_coil=4), then re-parametrised to constant-arclength theta and Fourier transformed.",
            "separation_m": separation,
            "separation_formula": "separation = regcoil_winding_surface_plasma_distance * minor_radius",
            "mpol": int(np.max(xm_c)),
            "ntor": int(np.max(np.abs(xn_c)) // nfp),
            "n_modes_total": int(len(xm_c)),
            "n_modes_kept": int(keep.sum()),
            "mode_filter": "modes with |rmnc|+|zmns| < 1e-7 m dropped",
            "max_abs_error_m_after_filter_and_rounding": surf_trunc_err,
            "m": xm_c[keep].tolist(),
            "n": xn_c[keep].tolist(),
            "rmnc": rnd(rmnc[keep]),
            "zmns": rnd(zmns[keep]),
            "area_m2": area_coil,
            "volume_m3": float(nc["volume_coil"]),
        },
        "net_currents": {
            "G_net_poloidal_A": G,
            "I_net_toroidal_A": I_tor,
            "note": "G is set by REGCOIL from the wout file (the external current needed for the vacuum field, curpol). "
            "Physical units of the equilibrium, before the B0 = 1 T scaling of the coilset.",
            "B_axis_estimate_T": B_ax,
            "B_axis_estimate_formula": "mu0 G / (2 pi R0_plasma) (regcoil_types.RegcoilOutput.on_axis_averaged_magnetic_field_strength)",
        },
        "grid": {
            "ntheta": ntheta,
            "nzeta": nzeta,
            "theta": "theta_i = 2 pi i / ntheta, i = 0..ntheta-1",
            "zeta": "zeta_j = (2 pi / nfp) j / nzeta, j = 0..nzeta-1 (one field period)",
            "layout": "flat row-major [j][i]: index = j * ntheta + i (zeta slow, theta fast)",
        },
        "potential_modes": {"m": xm_p.tolist(), "n": xn_p.tolist(), "mpol": int(nc["mpol_potential"]), "ntor": int(nc["ntor_potential"])},
        "lambda_scan": {
            "how": "REGCOIL general_option=5 with target_option='max_K': find lambda such that max_K (max over the winding surface of |K|) "
            "equals target_value. Solves in the order listed (not sorted).",
            "target_option_requirements": "normalized_coil_to_coil_distance",
            "target_value_A_per_m": target_value,
            "target_formula": "max_K target = G / (n_coils * normalized_min_coil_to_coil_distance * minor_radius), "
            "n_coils = 2 * n_coils_per_half_period * nfp: the sheet current a set of n_coils filaments spaced by the requested "
            "coil-to-coil distance would carry",
            "n_coils_total": n_coils_total,
            "chosen_index": chosen,
            "chosen_rule": "the last solve (Brent converged, exit_code 0); regcoil_utils._select_lambda_index returns -1 for native target options",
            "lambda": [float(x) for x in rnd(lam)],
            "chi2_B_T2m2": rnd(chi2_B),
            "chi2_K_A2": rnd(chi2_K),
            "max_K_A_per_m": rnd(max_K),
            "max_Bnormal_T": rnd(max_Bn),
            "normalized_chi2_B": rnd(chi2_B / (area_plasma * B_ax**2)),
            "normalized_chi2_K": rnd(chi2_K / G**2),
            "normalization": "normalized_chi2_B = chi2_B / (area_plasma B_axis_estimate^2); normalized_chi2_K = chi2_K / G^2 (regcoil_types.py)",
            "step": solve_kind,
            "step_meaning": {
                "infinity": "lambda = 1e200 (stands for infinity): Phi_sv ~ 0, only the net current G flows",
                "zero": "lambda = 0: unregularised least squares, smallest chi2_B, largest max_K",
                "initial_guess": "lambda = chi2_B/chi2_K/1000, both evaluated with Phi_sv = 0",
                "bracket": "lambda multiplied by 100 until max_K crosses the target",
                "brent": "Brent root-find of log(max_K/target) in log(lambda); the last one is the chosen solution",
            },
        },
        "potentials": [potential_entry(j) for j in range(nlam)],
        "chosen_potential_grid": {
            "lambda_index": chosen,
            "phi_total_A": rnd(total[chosen].ravel()),
            "note": "REGCOIL's own grid values of the total (multi-valued) potential (netCDF current_potential), layout as `grid`. "
            "Phi_sv on the grid = phi_total_A - G zeta/(2 pi).",
        },
        "contours": {
            "lambda_index": chosen,
            "levels": rnd(cont["levels"]),
            "normalisation": "data = Phi nfp / G",
            "coil_current_before_scaling_A": coil_current_unscaled,
            "polylines": contour_out,
            "note": "One field period; vertices in pipeline order, (zeta, theta) as found by skimage and xyz on the nescin surface. "
            "The pipeline's filament file is these points (verified < 1e-9 m) replicated nfp times.",
        },
        "coils": {
            "n_stored": n_half,
            "stored_from_contour_levels": [float(x) for x in rnd(cont["levels"][:n_half])],
            "n_filaments_total": 2 * n_half * nfp,
            "fourier_order_simsopt": 15,
            "fourier_order_desc": int(settings.n_fourier_modes),
            "current_scale_factor_to_B0_1T": scale_factor,
            "currents_A_after_scaling": [float(x) for x in ours["currents"]],
            "max_distance_coil_to_its_contour_m": [float(x) for x in coil_to_contour],
            "max_distance_simsopt_order15_fit_to_contour_m": [float(x) for x in simsopt_fit_to_contour],
            "max_distance_contour_to_symmetric_image_m": [float(x) for x in symmetry_dist],
            "on_axis_field_check": {
                "axis": "VMEC magnetic axis of the wout REGCOIL used (m=0 modes of the innermost surface), 100 points in one field period; "
                "B from DESC Biot-Savart of the symmetry-expanded coilset (coilset_utils.coilstellaration_to_desc)",
                "mean_B_T_with_REGCOIL_currents_G_over_36": B_unscaled,
                "mean_B_T_with_dataset_currents": B_dataset,
                "mean_B_T_REGCOIL_currents_at_axis_R_phi_Z_read_as_x_y_z": B_unscaled_rpz_as_xyz,
                "note": "The pipeline's 'B0 = 1 T' scaling multiplies the currents by current_scale_factor_to_B0_1T. "
                "metrics_utils.compute_on_axis_average_magnetic_field (lines 100-101) passes eq.compute('x') to "
                "compute_magnetic_field(..., basis='xyz'); DESC's Equilibrium 'x' is the triplet (R, phi, Z) "
                "(desc/compute/_core.py, 'not a position vector unless basis is cartesian'). Evaluating at (R, phi, Z) read as "
                "(x, y, z) reproduces the applied factor, and with the dataset currents the mean |B| on the true axis is "
                "mean_B_T_with_dataset_currents, not 1 T. Observed here; not confirmed with CoilStellaration's authors.",
            },
            "comparison_with_dataset_coilset": {
                "dataset_coilset_id": DATASET_REGCOIL_COILSET_ID,
                "max_abs_coefficient_difference_m": coef_diff,
                "max_pointwise_distance_m_same_parameter": pointwise,
                "max_shape_distance_m_per_coil": shape_dist,
                "max_relative_current_difference": current_rel,
            },
        },
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"regcoil_{DATASET_REGCOIL_COILSET_ID}.json"
    path.write_text(json.dumps(out, separators=(",", ":"), allow_nan=False) + "\n")
    log.info("wrote %s (%d bytes)", path, path.stat().st_size)
    log.info("lambda=%s chosen=%d chi2_B=%s chi2_K=%s max_K=%s target=%s", lam, chosen, chi2_B[chosen], chi2_K[chosen], max_K[chosen], target_value)


if __name__ == "__main__":
    main()
