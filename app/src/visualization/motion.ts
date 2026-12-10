/**
 * Pure helpers for the 2D views' animations: easing a displayed state toward its target,
 * and placing electrons along a wire. No physics: what is animated is the *input* of the
 * Biot–Savart operator, and every frame's field is computed exactly for what is drawn.
 */

/** One step of exponential easing with time constant tau [s] over dt [s]. Exact for any dt
 *  (frame-rate independent): after time tau the remaining gap is 1/e of what it was. */
export function easeStep(x: number, target: number, dt: number, tau: number): number {
  if (tau <= 0 || dt <= 0) return tau <= 0 ? target : x;
  return target + (x - target) * Math.exp(-dt / tau);
}

/**
 * One easing step for a whole array (e.g. a displayed field) toward `target`, in place.
 * Entries where either side is not finite (e.g. NaN on the wire) snap to the target.
 * Returns true once every entry is within `tol` of its target (they are then set equal).
 */
export function easeArrayStep(shown: Float64Array, target: Float64Array, dt: number, tau: number, tol: number): boolean {
  let arrived = true;
  for (let k = 0; k < shown.length; k++) {
    const t = target[k];
    if (!Number.isFinite(t) || !Number.isFinite(shown[k])) {
      shown[k] = t;
      continue;
    }
    shown[k] = easeStep(shown[k], t, dt, tau);
    if (Math.abs(shown[k] - t) > tol) arrived = false;
  }
  if (arrived) shown.set(target);
  return arrived;
}

/**
 * Points spaced evenly along a polyline (2D pixels or 3D metres: any number of coordinates),
 * shifted by `offset` along it.
 * Open polylines: carriers enter at one end and leave at the other as the offset changes.
 * Closed polylines: the spacing is adjusted so a whole number fits, with no seam.
 */
export function pointsAlongPolyline<P extends readonly number[]>(
  pts: readonly P[],
  closed: boolean,
  offset: number,
  spacing: number,
): number[][] {
  const n = pts.length;
  if (n < 2 || spacing <= 0) return [];
  const segCount = closed ? n : n - 1;
  const dist = (a: P, b: P) => Math.hypot(...a.map((v, d) => b[d] - v));
  const cum = [0];
  for (let s = 0; s < segCount; s++) cum.push(cum[s] + dist(pts[s], pts[(s + 1) % n]));
  const L = cum[segCount];
  if (L === 0) return [];
  const sp = closed ? L / Math.max(1, Math.round(L / spacing)) : spacing;
  const start = ((offset % sp) + sp) % sp;
  const out: number[][] = [];
  let seg = 0;
  for (let s = start; s < L - 1e-9; s += sp) {
    while (seg < segCount - 1 && cum[seg + 1] < s) seg++;
    const a = pts[seg], b = pts[(seg + 1) % n];
    const len = cum[seg + 1] - cum[seg];
    const u = len > 0 ? (s - cum[seg]) / len : 0;
    out.push(a.map((v, d) => v + u * (b[d] - v)));
  }
  return out;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
