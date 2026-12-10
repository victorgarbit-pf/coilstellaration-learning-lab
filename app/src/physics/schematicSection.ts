/**
 * An ILLUSTRATIVE field on one cross-section of the plasma boundary (Step 3.3's "what B·n
 * measures" figure). Not computed from coils: it shows what B·n means, nothing more.
 *
 * The section is real, a closed curve in the (R, Z) plane written as
 *   R(θ) = Σ_m rc[m] cos mθ,   Z(θ) = Σ_m zs[m] sin mθ,
 * with centre C = (rc[0], 0). At each point of it sits an arrow of unit length (the field's
 * direction), tilted out of the wall by an angle α with sin α = ε, the signed field error:
 *   d = cos α · t + sin α · n,   so   d · n = ε,
 * with t the section's unit tangent and n its outward unit normal. ε > 0: the field leaves the
 * boundary; ε < 0: it enters; ε = 0: it runs along it.
 */

export interface SectionCurve {
  /** R(θ) = Σ rc[m] cos mθ [m]. */
  rc: number[];
  /** Z(θ) = Σ zs[m] sin mθ [m]. */
  zs: number[];
}

type P2 = [number, number];

/**
 * A cross-section of a stellarator-symmetric boundary (`r_cos`, `z_sin` as in surface.ts) at
 * φ = 0, or at φ = π/NFP with `half`. In both planes the section is up–down symmetric, since
 * cos(mθ − nπ) = (−1)ⁿ cos mθ and sin(mθ − nπ) = (−1)ⁿ sin mθ.
 */
export function sectionFromBoundary(b: { r_cos: number[][]; z_sin: number[][] }, half = false): SectionCurve {
  const N = (b.r_cos[0].length - 1) / 2;
  const sum = (row: number[]) => row.reduce((a, v, j) => a + (half && Math.abs(j - N) % 2 === 1 ? -v : v), 0);
  return { rc: b.r_cos.map(sum), zs: b.z_sin.map(sum) };
}

export function sectionPoint(c: SectionCurve, theta: number): P2 {
  let R = 0, Z = 0;
  c.rc.forEach((a, m) => (R += a * Math.cos(m * theta)));
  c.zs.forEach((a, m) => (Z += a * Math.sin(m * theta)));
  return [R, Z];
}

/** dP/dθ. */
export function sectionTangent(c: SectionCurve, theta: number): P2 {
  let R = 0, Z = 0;
  c.rc.forEach((a, m) => (R -= m * a * Math.sin(m * theta)));
  c.zs.forEach((a, m) => (Z += m * a * Math.cos(m * theta)));
  return [R, Z];
}

export const sectionCentre = (c: SectionCurve): P2 => [c.rc[0], 0];

/** Outward unit normal of the section at θ. */
export function sectionNormal(c: SectionCurve, theta: number): P2 {
  const [tr, tz] = sectionTangent(c, theta);
  const len = Math.hypot(tr, tz);
  let n: P2 = [tz / len, -tr / len];
  const [pr, pz] = sectionPoint(c, theta);
  const [cr, cz] = sectionCentre(c);
  if (n[0] * (pr - cr) + n[1] * (pz - cz) < 0) n = [-n[0], -n[1]];
  return n;
}

/** The illustrative field arrow at θ, of unit length, with signed field error ε = d · n (|ε| ≤ 1). */
export interface WallArrow {
  /** Where it sits, on the section [m]. */
  base: P2;
  /** Its direction (unit vector). */
  dir: P2;
  /** Outward unit normal there. */
  normal: P2;
  /** ε = dir · normal: its part through the wall. */
  through: number;
}

export function wallArrow(c: SectionCurve, theta: number, epsilon: number): WallArrow {
  const e = Math.max(-1, Math.min(1, epsilon));
  const [tr, tz] = sectionTangent(c, theta);
  const len = Math.hypot(tr, tz);
  const t: P2 = [tr / len, tz / len];
  const n = sectionNormal(c, theta);
  const along = Math.sqrt(1 - e * e);
  return { base: sectionPoint(c, theta), dir: [along * t[0] + e * n[0], along * t[1] + e * n[1]], normal: n, through: e };
}
