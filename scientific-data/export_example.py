# /// script
# requires-python = ">=3.11"
# dependencies = ["pandas>=2.2", "pyarrow>=16", "huggingface_hub>=0.24", "numpy>=1.26"]
# ///
"""Export the curated real example used from Chapter 3 on: one row of CoilStellaration's
`results` table, with everything it references.

Run from the repository root:

    uv run scientific-data/export_example.py [REGCOIL_COILSET_ID]

The default is REGCOIL coilset DPT3MjzMbmJw5VV2mUrWrmQ, the warm start of
CoilStellaration's `examples/run_desc.py` (commit c60811b). Exactly one `results` row
references it; that row also names the requirements, the ConStellaration boundary, the
DESC-refined coilset and both metrics records.

Why the dataset and not a re-run of the examples: `run_desc.py` runs DESC with
`maxiter=10`, a demo setting, so its output is not the dataset's DESC coilset. The
dataset row is the benchmark's own reference result for this boundary and requirements.

Writes, to app/src/data/:
- coilset_<desc_coilset_id>.json   (same format as export_coilset.py)
- example_<regcoil_coilset_id>.json: provenance, IDs, requirements, boundary and both
  metrics records, all copied unchanged.

No physics is computed here, so the app can be tested against CoilStellaration's own
numbers. Requirements and boundary are copied unchanged. Metrics records are reduced to
what the app uses, losslessly or within a stated tolerance:

- `Binary` fields are stored in the dataset as dapper blobs (base64 `.npy`). They are
  decoded with `numpy.load`.
- `surf_eval_coords` and `coil_eval_params` are DESC `LinearGrid` nodes. They are
  replaced by the grid formula, after asserting the formula reproduces every stored
  value to 1e-12.
- Surface arrays (`normalized_field_error`) are written flat, in DESC node order (theta
  fastest, zeta slowest). The stored arrays have shape (n_theta, n_zeta), but that is a
  row-major reshape of node-ordered data, so a 2D view of them is scrambled; values and
  coordinates stay paired element-wise. See metrics_utils_v2.py lines 299 and 449.
- Large arrays no chapter uses are omitted (listed in `omitted_fields`), and the
  remaining large arrays are rounded to 7 significant digits.
"""

from __future__ import annotations

import base64
import datetime
import io
import json
import math
import sys

import huggingface_hub
import numpy as np
import pandas as pd

from export_coilset import OUT_DIR, REPO, REVISION, coilset_document, read_record

# From CoilStellaration c60811b, src/coilstellaration/data_utils.py lines 36-37.
CONSTELLARATION_REPO = "proxima-fusion/constellaration"
CONSTELLARATION_REVISION = "3346beff09e2e57f2b568d49e08e899c82900367"

DEFAULT_REGCOIL_ID = "DPT3MjzMbmJw5VV2mUrWrmQ"
# IDs hard-coded in CoilStellaration c60811b examples/run_regcoil.py and run_desc.py.
EXAMPLE_REQUIREMENTS_ID = "DegvKVVq5bPPwbVTAiEhPfR"
EXAMPLE_VMECPP_WOUT_ID = "DHTyQRcz3UAR3upPKKvCMfo"

RESULTS_SHARDS = ["eval-part-0", "train-part-0", "train-part-1", "train-part-2"]
ID_COLUMNS = [
    "requirements_id",
    "constellaration_boundary_id",
    "regcoil_coilset_id",
    "regcoil_metrics_id",
    "desc_coilset_id",
    "desc_metrics_id",
]


def utc_now() -> str:
    return datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")


def find_results_row(regcoil_id: str) -> tuple[str, dict]:
    fs = huggingface_hub.HfFileSystem()
    found: list[tuple[str, dict]] = []
    for shard in RESULTS_SHARDS:
        path = f"hf://datasets/{REPO}@{REVISION}/results/{shard}.parquet"
        with fs.open(path, "rb") as f:
            df = pd.read_parquet(f, filters=[("regcoil_coilset_id", "=", regcoil_id)])
        for _, row in df.iterrows():
            found.append((f"results/{shard}.parquet", row.to_dict()))
    if len(found) != 1:
        raise RuntimeError(f"expected one results row for {regcoil_id!r}, found {len(found)}")
    return found[0]


def read_boundary(plasma_config_id: str) -> dict:
    """The ConStellaration `default` row, read for the columns `data_utils.load_dataframes`
    joins (`boundary.json`, `misc.vmecpp_wout_id`, `misc.desc_equilibrium_id`)."""
    fs = huggingface_hub.HfFileSystem()
    base = f"datasets/{CONSTELLARATION_REPO}@{CONSTELLARATION_REVISION}/data"
    columns = ["plasma_config_id", "boundary.json", "misc.vmecpp_wout_id", "misc.desc_equilibrium_id"]
    for path in sorted(fs.glob(f"{base}/*.parquet")):
        with fs.open(path, "rb") as f:
            df = pd.read_parquet(f, filters=[("plasma_config_id", "=", plasma_config_id)], columns=columns)
        if len(df):
            row = df.iloc[0]
            return {
                "shard": path.split(f"@{CONSTELLARATION_REVISION}/", 1)[1],
                "vmecpp_wout_id": row["misc.vmecpp_wout_id"],
                "desc_equilibrium_id": row["misc.desc_equilibrium_id"],
                "record": json.loads(row["boundary.json"]),
            }
    raise KeyError(f"boundary {plasma_config_id!r} not in {CONSTELLARATION_REPO}@{CONSTELLARATION_REVISION}")


SIG_DIGITS = 7
# Unused by any planned chapter, and each is a large array.
OMITTED_FIELDS = [
    "quadratic_flux",
    "local_quadratic_flux",
    "coil_torsions",
    "normalized_coil_torsions",
    "normalized_coil_curvatures",  # = coil_curvatures * minor_radius (types.py Metrics)
]


def decode(value):
    """A dapper blob (base64 `.npy`) to a numpy array; anything else unchanged."""
    if isinstance(value, dict) and value.get("dapper_is_blob") is True:
        raw = base64.b64decode(value["content"], validate=True)
        assert len(raw) == int(value["content_length"])
        return np.load(io.BytesIO(raw), allow_pickle=False)
    return value


def rounded(a: np.ndarray) -> list:
    """Round to SIG_DIGITS significant digits and check the rounding error."""
    out = np.array([float(f"{x:.{SIG_DIGITS - 1}e}") for x in a.ravel()]).reshape(a.shape)
    scale = np.maximum(np.abs(a), np.finfo(float).tiny)
    assert np.max(np.abs(out - a) / scale) <= 0.5 * 10 ** (1 - SIG_DIGITS)
    return out.tolist()


def reduce_metrics(record: dict, nfp: int) -> dict:
    m = {k: decode(v) for k, v in record.items()}

    # Surface grid: DESC LinearGrid(M, N, NFP, sym=True) nodes, theta fastest.
    coords = np.asarray(m.pop("surf_eval_coords")).reshape(2, -1)
    n_theta = np.unique(coords[0].round(12)).size
    n_zeta = np.unique(coords[1].round(12)).size
    j = np.tile(np.arange(n_theta), n_zeta)
    i = np.repeat(np.arange(n_zeta), n_theta)
    assert np.allclose(coords[0], (j + 0.5) * math.pi / n_theta, rtol=0, atol=1e-12)
    assert np.allclose(coords[1], i * 2 * math.pi / (nfp * n_zeta), rtol=0, atol=1e-12)

    # Coil parameter grid: DESC LinearGrid(N) on [0, 2pi), endpoint excluded.
    params = np.asarray(m.pop("coil_eval_params"))
    assert np.allclose(params, np.arange(params.size) * 2 * math.pi / params.size, rtol=0, atol=1e-12)

    field_error = np.asarray(m.pop("normalized_field_error")).reshape(-1)
    curvatures = np.asarray(m.pop("coil_curvatures"))
    for k in OMITTED_FIELDS:
        m.pop(k, None)

    out = {k: (v.tolist() if isinstance(v, np.ndarray) else v) for k, v in m.items()}
    out["surface_grid"] = {
        "n_theta": n_theta,
        "n_zeta": n_zeta,
        "theta": "theta_j = (j + 0.5) * pi / n_theta, j = 0..n_theta-1 (half poloidal turn: stellarator symmetry)",
        "zeta": "zeta_i = i * 2 * pi / (n_field_periods * n_zeta), i = 0..n_zeta-1 (one field period)",
        "order": "flat, node k = i * n_theta + j (theta fastest)",
    }
    out["normalized_field_error"] = rounded(field_error)
    out["coil_eval_grid"] = {
        "n": int(params.size),
        "s": "s_k = k * 2 * pi / n, k = 0..n-1 (curve parameter, as in fourierCurve.ts)",
    }
    out["coil_curvatures"] = rounded(curvatures)
    return out


def jsonable(value):
    """Parquet scalars (numpy types, NaN) to plain JSON values."""
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and value != value:
        return None
    return value


def main() -> None:
    regcoil_id = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_REGCOIL_ID
    results_shard, row = find_results_row(regcoil_id)
    ids = {k: row[k] for k in ID_COLUMNS}

    requirements = read_record(ids["requirements_id"], "requirements")
    regcoil_metrics = read_record(ids["regcoil_metrics_id"], "metrics")
    desc_metrics = read_record(ids["desc_metrics_id"], "metrics")
    boundary = read_boundary(ids["constellaration_boundary_id"])

    # Sanity: the default example must be the one CoilStellaration's scripts use.
    if regcoil_id == DEFAULT_REGCOIL_ID:
        assert ids["requirements_id"] == EXAMPLE_REQUIREMENTS_ID, ids["requirements_id"]
        assert boundary["vmecpp_wout_id"] == EXAMPLE_VMECPP_WOUT_ID, boundary["vmecpp_wout_id"]

    nfp = int(boundary["record"]["n_field_periods"])
    loader = "coilstellaration c60811b src/coilstellaration/data_utils.py"
    out = {
        "provenance": {
            "exported_utc": utc_now(),
            "script": "scientific-data/export_example.py",
            "dataset": REPO,
            "dataset_revision": REVISION,
            "results_shard": results_shard,
            "boundary_dataset": CONSTELLARATION_REPO,
            "boundary_dataset_revision": CONSTELLARATION_REVISION,
            "boundary_shard": boundary["shard"],
            "requirements_shard": requirements["shard"],
            "regcoil_metrics_shard": regcoil_metrics["shard"],
            "desc_metrics_shard": desc_metrics["shard"],
            "loader_reference": f"{loader} load_object_by_id, load_dataframes",
            "schema_reference": "coilstellaration c60811b src/coilstellaration/types.py "
            "(Requirements, Metrics); constellaration SurfaceRZFourier (boundary)",
            "note": "Requirements and boundary copied unchanged. Metrics reduced as described "
            "in the script docstring (blobs decoded, grids replaced by verified formulas, "
            f"large arrays rounded to {SIG_DIGITS} significant digits). The DESC coilset is the "
            "dataset's reference result for this row, not the output of examples/run_desc.py "
            "(which uses maxiter=10).",
            "omitted_fields": OMITTED_FIELDS,
        },
        "ids": {
            **ids,
            "vmecpp_wout_id": boundary["vmecpp_wout_id"],
            "desc_equilibrium_id": boundary["desc_equilibrium_id"],
        },
        "results_row": {
            k: jsonable(v)
            for k, v in row.items()
            if k.startswith(("reqs/", "benchmark/", "baseline_labels/")) or k == "boundary.n_field_periods"
        },
        "requirements": requirements["record"],
        "boundary": boundary["record"],
        "metrics": {
            "regcoil": reduce_metrics(regcoil_metrics["record"], nfp),
            "desc": reduce_metrics(desc_metrics["record"], nfp),
        },
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    example_path = OUT_DIR / f"example_{regcoil_id}.json"
    # Compact: with indentation, every number of the 13k-node surface arrays gets a line.
    example_path.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    coilset_path = OUT_DIR / f"coilset_{ids['desc_coilset_id']}.json"
    coilset_path.write_text(json.dumps(coilset_document(ids["desc_coilset_id"]), indent=1) + "\n")
    for p in (example_path, coilset_path):
        print(f"wrote {p} ({p.stat().st_size} bytes)")
    print("metrics keys:", sorted(out["metrics"]["desc"]))
    print("boundary keys:", sorted(boundary["record"]))


if __name__ == "__main__":
    main()
