# /// script
# requires-python = ">=3.11"
# dependencies = ["pandas>=2.2", "pyarrow>=16", "huggingface_hub>=0.24", "numpy>=1.26"]
# ///
"""Export the welcome page's example: one plasma boundary and its refined (DESC) coilset,
chosen to look simple, with the results-row summary metrics that the app's tests check.

Run from the repository root:

    uv run scientific-data/export_welcome.py [REGCOIL_COILSET_ID]

Why a second example: the curated example of Chapters 3-7 (export_example.py) is the
one CoilStellaration's own scripts use, and its refined coils are wiggly (36 coils, each
with an integrated curvature of up to 13.5 rad). The welcome page only has to show what an
input and an output look like, so it uses a calmer row of the same dataset.

How the default row was chosen (results table, dataset revision below; reproducible with
pandas on the `results/*.parquet` shards):
- `baseline_labels/meets_relative_error_thresholds` is true and
  `desc_metrics/normalized_field_error/max` < 0.05;
- among those, the rows with 3 field periods and 5 coils per half-period (30 coils, the
  benchmark's most common configuration) were sorted by
  `desc_metrics/coil_integrated_curvatures/max` (a plain ring has 2 pi), and the first,
  REGCOIL coilset Dbo6dqcRFGaTZz64rTo5XCB, was taken after a visual check. Its refined coils
  have at most 9.5 rad; it is in the fixed-shape track.

Writes, to app/src/data/:
- coilset_<desc_coilset_id>.json (same format as export_coilset.py)
- welcome_<regcoil_coilset_id>.json: provenance, IDs, the boundary (copied unchanged) and
  the results row's benchmark labels and DESC summary metrics (copied unchanged).
"""

from __future__ import annotations

import json
import sys

from export_coilset import OUT_DIR, REPO, REVISION, coilset_document
from export_example import (
    CONSTELLARATION_REPO,
    CONSTELLARATION_REVISION,
    ID_COLUMNS,
    find_results_row,
    jsonable,
    read_boundary,
    utc_now,
)

DEFAULT_REGCOIL_ID = "Dbo6dqcRFGaTZz64rTo5XCB"
SUMMARY_PREFIXES = (
    "desc_metrics/normalized_field_error/",
    "desc_metrics/coil_integrated_curvatures/",
    "desc_metrics/normalized_coil_curvatures/",
    "desc_metrics/normalized_coil_to_coil_min_distances/",
    "desc_metrics/normalized_coil_to_plasma_min_distances/",
    "desc_metrics/n_coils_per_half_period",
    "benchmark/",
    "baseline_labels/meets_relative_error_thresholds",
    "boundary.n_field_periods",
)


def main() -> None:
    regcoil_id = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_REGCOIL_ID
    results_shard, row = find_results_row(regcoil_id)
    ids = {k: row[k] for k in ID_COLUMNS}
    boundary = read_boundary(ids["constellaration_boundary_id"])

    out = {
        "provenance": {
            "exported_utc": utc_now(),
            "script": "scientific-data/export_welcome.py",
            "dataset": REPO,
            "dataset_revision": REVISION,
            "results_shard": results_shard,
            "boundary_dataset": CONSTELLARATION_REPO,
            "boundary_dataset_revision": CONSTELLARATION_REVISION,
            "boundary_shard": boundary["shard"],
            "loader_reference": "coilstellaration c60811b src/coilstellaration/data_utils.py load_dataframes",
            "note": "Boundary and results-row values copied unchanged. Chosen for its smooth "
            "coils; the selection is described in the script docstring.",
        },
        "ids": {**ids, "vmecpp_wout_id": boundary["vmecpp_wout_id"]},
        "results_row": {k: jsonable(v) for k, v in row.items() if k.startswith(SUMMARY_PREFIXES)},
        "boundary": boundary["record"],
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"welcome_{regcoil_id}.json"
    path.write_text(json.dumps(out, indent=1) + "\n")
    coilset_path = OUT_DIR / f"coilset_{ids['desc_coilset_id']}.json"
    coilset_path.write_text(json.dumps(coilset_document(ids["desc_coilset_id"]), indent=1) + "\n")
    for p in (path, coilset_path):
        print(f"wrote {p} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
