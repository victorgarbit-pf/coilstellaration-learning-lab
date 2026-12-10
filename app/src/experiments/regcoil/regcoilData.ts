/**
 * Chapter 5's data: CoilStellaration's own REGCOIL run for the curated example
 * (scientific-data/export_regcoil.py → regcoil_DPT3MjzMbmJw5VV2mUrWrmQ.json), evaluated in
 * the browser with physics/regcoil.ts (tested against REGCOIL's own numbers).
 */

import rc from "../../data/regcoil_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { rotateZ } from "../../physics/coilset";
import { PotentialGrid, WindingPoint, WindingSurface, potentialGrid, windingGrid, windingSection } from "../../physics/regcoil";
import { Vector3 } from "../../physics/vector3";
import { ViewSurface } from "../../visualization/CoilViewport3D";
import { ColorScale, RGB, divergingColor, normalize } from "../../visualization/colormap";

export const RC = rc;
export const WS: WindingSurface = rc.winding_surface;
export const MODES = rc.potential_modes;
export const G = rc.net_currents.G_net_poloidal_A;
export const NFP = rc.plasma.n_field_periods;
export const NT = rc.grid.ntheta;
export const NZ = rc.grid.nzeta;
export const SPAN = (2 * Math.PI) / NFP;
export const MINOR_RADIUS = rc.plasma.minor_radius_m;
export const SEPARATION = rc.winding_surface.separation_m;
export const LS = rc.lambda_scan;
export const CHOSEN = LS.chosen_index;
export const TARGET_K = LS.target_value_A_per_m;
export const LEVELS: number[] = rc.contours.levels;
export const N_STORED = rc.coils.n_stored;

/** The distinct solves, from no regularization to full (the Brent refinements collapse into the chosen one). */
export const SOLVE_ORDER: { index: number; label: string }[] = [
  { index: 1, label: "λ = 0" },
  { index: 2, label: "λ = 3·10⁻¹⁷" },
  { index: 3, label: "λ = 3·10⁻¹⁵" },
  { index: CHOSEN, label: "λ = 3.76·10⁻¹⁵ (chosen)" },
  { index: 4, label: "λ = 3·10⁻¹³" },
  { index: 0, label: "λ → ∞" },
];

let points: WindingPoint[] | null = null;
/** Winding-surface geometry on REGCOIL's grid (one field period). */
export function gridPoints(): WindingPoint[] {
  if (!points) points = windingGrid(WS, NT, NZ, SPAN);
  return points;
}

const cache = new Map<number, PotentialGrid>();
/** Φ and |K| for solve `index` on REGCOIL's 64 × 64 grid (one field period). */
export function solve(index: number): PotentialGrid {
  let g = cache.get(index);
  if (!g) {
    g = potentialGrid(gridPoints(), MODES, rc.potentials[index].phi_sv_mn, G, NT, NZ, SPAN);
    cache.set(index, g);
  }
  return g;
}

/**
 * Φ·NFP/G on a (NZ + 1) × (NT + 1) grid, x = ζ index (fast), y = θ index: the extra column
 * is the next period (value + 1), the extra row θ = 2π (same as θ = 0). Ready for contouring.
 */
export function contourData(g: PotentialGrid): Float64Array {
  const nx = NZ + 1, ny = NT + 1;
  const out = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const t = j % NT, z = i % NZ;
      out[j * nx + i] = (g.phi[z * NT + t] * NFP) / G + (i === NZ ? 1 : 0);
    }
  }
  return out;
}

let phiScale: ColorScale | null = null;
/**
 * Colour scale of the single-valued current potential Φ_sv [A]: linear, symmetric, saturating
 * at the chosen solve's largest |Φ_sv|, rounded up to 10 kA.
 */
export function potentialScale(): ColorScale {
  if (!phiScale) {
    let m = 0;
    for (const v of solve(CHOSEN).phiSv) m = Math.max(m, Math.abs(v));
    phiScale = { mode: "linear", vMax: Math.ceil(m / 1e4) * 1e4, linThreshold: 0 };
  }
  return phiScale;
}

/** Φ_sv colour: red–blue (blue < 0 < red), as the user asked for Chapter 5. */
export const potentialColor = (v: number): RGB => divergingColor(normalize(v, potentialScale()));

/** The winding surface round the whole torus (θ fast, all periods), coloured by Φ_sv or plain. */
export function windingSurfaceView(g: PotentialGrid | null, opacity = 1): ViewSurface {
  const pts = gridPoints();
  const positions: Vector3[] = [];
  const colors: RGB[] = [];
  for (let p = 0; p < NFP; p++) {
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NT; i++) {
        const k = j * NT + i;
        positions.push(rotateZ(pts[k].position, p * SPAN));
        colors.push(g ? potentialColor(g.phiSv[k]) : [236, 230, 205]);
      }
    }
  }
  return { positions, nU: NT, nV: NZ * NFP, colors, opacity };
}

/** The 12 contours of one field period in 3D, copied to all periods. */
export function contourCurves(): { points: Vector3[]; level: number; stored: boolean }[] {
  const out: { points: Vector3[]; level: number; stored: boolean }[] = [];
  rc.contours.polylines.forEach((c, j) => {
    const base = c.xyz.map(([x, y, z]) => ({ x, y, z }));
    for (let p = 0; p < NFP; p++) out.push({ points: base.map((q) => rotateZ(q, p * SPAN)), level: c.level, stored: j < N_STORED });
  });
  return out;
}

/** Contours as (ζ, θ) polylines on the map, split where they wrap. */
export function contourPaths(): { pieces: [number, number][][]; stored: boolean }[] {
  return rc.contours.polylines.map((c, j) => {
    const pieces: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (let k = 0; k < c.zeta.length; k++) {
      const z = ((c.zeta[k] % SPAN) + SPAN) % SPAN, t = ((c.theta[k] % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const prev = cur[cur.length - 1];
      if (prev && (Math.abs(prev[0] - z) > SPAN / 2 || Math.abs(prev[1] - t) > Math.PI)) {
        pieces.push(cur);
        cur = [];
      }
      cur.push([z, t]);
    }
    if (cur.length) pieces.push(cur);
    return { pieces, stored: j < N_STORED };
  });
}

export const windingOutline = (phi: number) => windingSection(WS, phi);
