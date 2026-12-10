# /// script
# requires-python = ">=3.11"
# dependencies = ["pandas>=2.2", "pyarrow>=16", "huggingface_hub>=0.24"]
# ///
"""Export one CoilStellaration coilset to JSON for the learning lab.

Run from the repository root:

    uv run scientific-data/export_coilset.py [COILSET_ID]

It reads the record the same way CoilStellaration's `data_utils.load_coilset_by_id`
does (CoilStellaration commit c60811b, src/coilstellaration/data_utils.py): look the
ID up in `coilsets/id_to_file_map.parquet`, then read the `json` column of that row
from the shard it points to. The dataset revision is the one CoilStellaration pins.

The Fourier coefficients are copied exactly as stored; nothing is fitted, resampled
or rescaled here. Geometry processing (curve evaluation, projection) happens in the
app, in tested TypeScript.
"""

from __future__ import annotations

import datetime
import json
import pathlib
import sys

import huggingface_hub
import pandas as pd

# From CoilStellaration c60811b, src/coilstellaration/data_utils.py lines 34-35.
REPO = "proxima-fusion/coilstellaration"
REVISION = "f505cc890ff2f5cf24a6d68f4b5156d0a3fecb5c"
# The precomputed REGCOIL coilset used by CoilStellaration's examples/run_desc.py.
DEFAULT_ID = "DPT3MjzMbmJw5VV2mUrWrmQ"

OUT_DIR = pathlib.Path(__file__).resolve().parent.parent / "app" / "src" / "data"


def read_record(object_id: str, table: str = "coilsets") -> dict:
    """One record of a CoilStellaration table (`coilsets`, `metrics`, `requirements`),
    read as `data_utils.load_object_by_id` does."""
    fs = huggingface_hub.HfFileSystem()
    base = f"hf://datasets/{REPO}@{REVISION}/{table}"
    with fs.open(f"{base}/id_to_file_map.parquet", "rb") as f:
        index = pd.read_parquet(f, filters=[("id", "=", object_id)], columns=["id", "path"])
    if index.empty:
        raise KeyError(f"{table} {object_id!r} not in {REPO}@{REVISION}")
    shard = str(index.iloc[0]["path"])
    with fs.open(f"hf://datasets/{REPO}@{REVISION}/{shard}", "rb") as f:
        rows = pd.read_parquet(f, filters=[("id", "=", object_id)], columns=["id", "json"])
    if rows.empty:
        raise KeyError(f"{table} {object_id!r} listed in the index but missing from {shard}")
    return {"shard": shard, "record": json.loads(rows.iloc[0]["json"])}


def coilset_document(object_id: str) -> dict:
    """The exported file for one coilset: provenance plus the record, unchanged."""
    got = read_record(object_id)
    return {
        "provenance": {
            "dataset": REPO,
            "dataset_revision": REVISION,
            "table": "coilsets",
            "shard": got["shard"],
            "id": object_id,
            "loader_reference": "coilstellaration c60811b src/coilstellaration/data_utils.py load_coilset_by_id",
            "schema_reference": "coilstellaration c60811b src/coilstellaration/types.py Coilset",
            "exported_utc": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
            "note": "Coefficients copied unchanged. DESC FourierXYZCoil layout per coil: "
            "[sin N, ..., sin 1, const, cos 1, ..., cos N], parameter s in [0, 2pi). "
            "Unique (pre-symmetry-expansion) coils only.",
        },
        "coilset": got["record"],
    }


def main() -> None:
    object_id = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_ID
    out = coilset_document(object_id)
    rec = out["coilset"]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"coilset_{object_id}.json"
    path.write_text(json.dumps(out, indent=1) + "\n")
    keys = sorted(rec)
    print(f"wrote {path} ({path.stat().st_size} bytes); record keys: {keys}")


if __name__ == "__main__":
    main()
