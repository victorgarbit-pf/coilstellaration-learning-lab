/**
 * REGCOIL's winding surface and current potential, evaluated from the exported Fourier modes
 * (scientific-data/export_regcoil.py; formulas from landreman/regcoil 6f5e3f7):
 *
 *   winding surface  R = Σ rmnc cos(mθ − nζ),  Z = Σ zmns sin(mθ − nζ)   (n includes NFP)
 *   current potential Φ = Σ φ_mn sin(mθ − nζ) + G ζ/2π                    (I = 0 here)
 *   sheet current    K = n̂ × ∇Φ,  |K| = |Φ_ζ r_θ − Φ_θ r_ζ| / |r_θ × r_ζ|
 *
 * Contours of Φ are the current's streamlines; between two contours flows their difference
 * in Φ. Pure numerics: no React, no DOM.
 */

import { Vector3 } from "./vector3";

export interface WindingSurface {
  m: number[];
  n: number[];
  rmnc: number[];
  zmns: number[];
}

export interface PotentialModes {
  m: number[];
  n: number[];
}

export interface WindingPoint {
  position: Vector3;
  /** ∂r/∂θ and ∂r/∂ζ. */
  dTheta: Vector3;
  dZeta: Vector3;
}

export function windingPoint(ws: WindingSurface, theta: number, zeta: number): WindingPoint {
  let R = 0, Z = 0, Rt = 0, Rz = 0, Zt = 0, Zz = 0;
  for (let k = 0; k < ws.m.length; k++) {
    const a = ws.m[k] * theta - ws.n[k] * zeta;
    const c = Math.cos(a), s = Math.sin(a);
    R += ws.rmnc[k] * c;
    Z += ws.zmns[k] * s;
    Rt -= ws.m[k] * ws.rmnc[k] * s;
    Rz += ws.n[k] * ws.rmnc[k] * s;
    Zt += ws.m[k] * ws.zmns[k] * c;
    Zz -= ws.n[k] * ws.zmns[k] * c;
  }
  const cz = Math.cos(zeta), sz = Math.sin(zeta);
  return {
    position: { x: R * cz, y: R * sz, z: Z },
    dTheta: { x: Rt * cz, y: Rt * sz, z: Zt },
    dZeta: { x: Rz * cz - R * sz, y: Rz * sz + R * cz, z: Zz },
  };
}

/** Single-valued part Φ_sv and its derivatives at (θ, ζ). */
export function potentialSv(modes: PotentialModes, phi: number[], theta: number, zeta: number): { value: number; dTheta: number; dZeta: number } {
  let v = 0, t = 0, z = 0;
  for (let k = 0; k < modes.m.length; k++) {
    const a = modes.m[k] * theta - modes.n[k] * zeta;
    const c = Math.cos(a);
    v += phi[k] * Math.sin(a);
    t += phi[k] * modes.m[k] * c;
    z -= phi[k] * modes.n[k] * c;
  }
  return { value: v, dTheta: t, dZeta: z };
}

export interface PotentialGrid {
  nTheta: number;
  nZeta: number;
  /** ζ range covered: [0, zetaSpan). */
  zetaSpan: number;
  /** Flat [j][i] (ζ slow, θ fast): Φ total [A], Φ_sv [A], |K| [A/m]. */
  phi: Float64Array;
  phiSv: Float64Array;
  k: Float64Array;
}

/**
 * Φ and |K| on θ_i = 2πi/nTheta, ζ_j = zetaSpan·j/nZeta, the layout of REGCOIL's own grid
 * (export `grid`). `points` may be passed in to reuse the surface geometry between solves.
 */
export function potentialGrid(
  ws: WindingSurface | WindingPoint[],
  modes: PotentialModes,
  phi: number[],
  G: number,
  nTheta: number,
  nZeta: number,
  zetaSpan: number,
): PotentialGrid {
  const pts = Array.isArray(ws) ? ws : windingGrid(ws, nTheta, nZeta, zetaSpan);
  const N = nTheta * nZeta;
  const out: PotentialGrid = { nTheta, nZeta, zetaSpan, phi: new Float64Array(N), phiSv: new Float64Array(N), k: new Float64Array(N) };
  for (let j = 0; j < nZeta; j++) {
    const zeta = (zetaSpan * j) / nZeta;
    for (let i = 0; i < nTheta; i++) {
      const theta = (2 * Math.PI * i) / nTheta;
      const idx = j * nTheta + i;
      const p = potentialSv(modes, phi, theta, zeta);
      const pzTotal = p.dZeta + G / (2 * Math.PI);
      const { dTheta: rt, dZeta: rz } = pts[idx];
      const kx = pzTotal * rt.x - p.dTheta * rz.x, ky = pzTotal * rt.y - p.dTheta * rz.y, kz = pzTotal * rt.z - p.dTheta * rz.z;
      const nx = rt.y * rz.z - rt.z * rz.y, ny = rt.z * rz.x - rt.x * rz.z, nz = rt.x * rz.y - rt.y * rz.x;
      out.phiSv[idx] = p.value;
      out.phi[idx] = p.value + (G * zeta) / (2 * Math.PI);
      out.k[idx] = Math.hypot(kx, ky, kz) / Math.hypot(nx, ny, nz);
    }
  }
  return out;
}

/** Surface points on the same grid layout as `potentialGrid`. */
export function windingGrid(ws: WindingSurface, nTheta: number, nZeta: number, zetaSpan: number): WindingPoint[] {
  const pts: WindingPoint[] = [];
  for (let j = 0; j < nZeta; j++) for (let i = 0; i < nTheta; i++) pts.push(windingPoint(ws, (2 * Math.PI * i) / nTheta, (zetaSpan * j) / nZeta));
  return pts;
}

/** The (R, Z) outline of the winding surface at toroidal angle ζ. */
export function windingSection(ws: WindingSurface, zeta: number, n = 200): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const p = windingPoint(ws, (2 * Math.PI * i) / n, zeta).position;
    return [Math.hypot(p.x, p.y), p.z];
  });
}
