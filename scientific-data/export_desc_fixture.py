# /// script
# requires-python = ">=3.11"
# dependencies = ["desc-opt==0.17.1"]
# ///
"""Evaluate an exported coilset with DESC itself, as a test fixture for the app.

Run from the repository root, after export_coilset.py:

    uv run scientific-data/export_desc_fixture.py [COILSET_ID]

It builds the DESC CoilSet exactly as CoilStellaration's `coilstellaration_to_desc`
does (coilstellaration c60811b, src/coilstellaration/coilset_utils.py), then records:
- the positions of all symmetry-expanded coils at fixed curve parameters s
  (DESC `CoilSet._compute_position`, the code that applies stellarator symmetry and
  field-period rotation), and
- the magnetic field B at a few evaluation points (DESC `compute_magnetic_field`), with
  DESC's default quadrature grid and with a fine one.

The app's TypeScript (fourierCurve.ts, coilset expansion, Biot–Savart) is tested
against these numbers, so its geometry and field match DESC's, not a reimplementation's.
"""

from __future__ import annotations

import datetime
import json
import pathlib
import sys

import numpy as np
from desc import __version__ as desc_version
from desc.coils import CoilSet, FourierXYZCoil
from desc.grid import LinearGrid

DATA = pathlib.Path(__file__).resolve().parent.parent / "app" / "src" / "data"
DEFAULT_ID = "DPT3MjzMbmJw5VV2mUrWrmQ"
N_S = 16
FINE_N = 1000  # LinearGrid(N=...) for the fine-quadrature field


def main() -> None:
    object_id = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_ID
    exported = json.loads((DATA / f"coilset_{object_id}.json").read_text())
    cs = exported["coilset"]

    coils = [
        FourierXYZCoil(
            X_n=np.asarray(cs["coil_x_n"][i]),
            Y_n=np.asarray(cs["coil_y_n"][i]),
            Z_n=np.asarray(cs["coil_z_n"][i]),
            current=float(cs["currents"][i]),
        )
        for i in range(len(cs["coil_x_n"]))
    ]
    coilset = CoilSet(*coils, NFP=int(cs["n_field_periods"]), sym=bool(cs["is_stellarator_symmetric"]), check_intersection=False)

    s = np.linspace(0, 2 * np.pi, N_S, endpoint=False)
    grid = LinearGrid(zeta=s)
    xyz = np.asarray(coilset._compute_position(grid=grid, basis="xyz"))  # (n_coils, N_S, 3)
    currents = np.asarray(coilset._all_currents())

    # Evaluation points: inside the coils, on and off the midplane, at several toroidal angles.
    pts = []
    for phi in (0.0, 0.3, 1.2, 2.5, 4.0):
        for R, Z in ((1.05, 0.0), (0.95, 0.12), (1.15, -0.1)):
            pts.append([R * np.cos(phi), R * np.sin(phi), Z])
    pts = np.asarray(pts)
    B = np.asarray(coilset.compute_magnetic_field(pts, basis="xyz"))
    # The same, with a fine quadrature grid on each coil (DESC's default grid is coarse).
    B_fine = np.asarray(coilset.compute_magnetic_field(pts, basis="xyz", source_grid=LinearGrid(N=FINE_N)))

    out = {
        "provenance": {
            "coilset_file": f"coilset_{object_id}.json",
            "desc_version": desc_version,
            "builder_reference": "coilstellaration c60811b src/coilstellaration/coilset_utils.py coilstellaration_to_desc",
            "positions": "CoilSet._compute_position(grid=LinearGrid(zeta=s), basis='xyz')",
            "field": "CoilSet.compute_magnetic_field(points, basis='xyz'): B with DESC's default source grid, B_fine with a fine one",
            "exported_utc": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        },
        "s": s.tolist(),
        "positions": xyz.tolist(),
        "currents": currents.tolist(),
        "points": pts.tolist(),
        "B": B.tolist(),
        "B_fine": B_fine.tolist(),
        "B_fine_source_grid": f"LinearGrid(N={FINE_N})",
    }
    path = DATA / f"desc_fixture_{object_id}.json"
    path.write_text(json.dumps(out) + "\n")
    print(f"wrote {path}: {xyz.shape[0]} coils x {N_S} points, {len(pts)} field points, DESC {desc_version}")


if __name__ == "__main__":
    main()
