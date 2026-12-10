/**
 * The hidden coil of Step 3.1 (data/beanTarget.ts): an illustrative bean shape, not
 * CoilStellaration data, carrying the lab's 500 A, and the mismatch set-up of the challenge.
 */

import { BEAN_FOURIER } from "../../data/beanTarget";
import { FieldTarget, makeFieldTarget } from "../../physics/fieldMatch";
import { Filament } from "../../physics/filament";
import { samplePlanarSeries } from "../../physics/fourierCurve";
import { planarFieldOnGrid } from "../../physics/planarField";
import { ColorScale, normalize } from "../../visualization/colormap";
import { COIL_CURRENT } from "../biot-savart/sharedCoil";
import { GRID } from "../biot-savart/WireFieldView";

export const HIDDEN_CURRENT = COIL_CURRENT; // A
export const HIDDEN_COIL: Filament = { points: samplePlanarSeries(BEAN_FOURIER.u, BEAN_FOURIER.v, 192), closed: true };
export const HIDDEN_OUTLINE: [number, number][] = HIDDEN_COIL.points.map((p) => [p.x, p.y]);

/**
 * Mismatch is compared after a symmetric-log transform (±2 mT, linear below 20 µT), so "0" means
 * the two pictures are identical and the huge values next to a wire do not dominate. Kept apart
 * from the display's COLOR_SCALE so changing the colours does not change the mismatch.
 */
const MISMATCH_SCALE: ColorScale = { mode: "symlog", vMax: 2e-3, linThreshold: 2e-5 };
export const toColour = (bz: number) => normalize(bz, MISMATCH_SCALE);
/** Coarse grid for the mismatch: fast enough for the optimizer's finite differences. */
const LOSS_GRID = { ...GRID, nx: 41, ny: 41 };
/** Nodes this close to the hidden coil are left out of the mismatch (its field diverges there). */
const LOSS_MIN_DISTANCE = 0.05; // m

export const HIDDEN_TARGET: FieldTarget = makeFieldTarget(HIDDEN_COIL, HIDDEN_CURRENT, LOSS_GRID, toColour, LOSS_MIN_DISTANCE);
/** The target field on the full plot grid (thumbnail and difference view). */
export const HIDDEN_FIELD = planarFieldOnGrid(HIDDEN_COIL, HIDDEN_CURRENT, GRID);
/** Goal for the mismatch: below this, the pictures are hard to tell apart. */
export const MISMATCH_GOAL = 0.02;

export const pct = (m: number) => `${(100 * m).toFixed(m < 0.1 ? 1 : 0)}%`;
