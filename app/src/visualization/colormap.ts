/**
 * Diverging colour map and normalisations for signed field components.
 *
 * Palette: red (negative) → near-white (zero) → blue (positive), ColorBrewer "RdBu".
 * Red/blue stays distinguishable for the common forms of colour-vision deficiency.
 * Inside the heatmap, red means "B_z < 0, into the screen", not an error.
 */

export type RGB = [number, number, number];

const STOPS: { t: number; c: RGB }[] = [
  { t: -1, c: [103, 0, 31] },
  { t: -0.5, c: [214, 96, 77] },
  { t: -0.15, c: [250, 212, 192] },
  { t: 0, c: [247, 247, 247] },
  { t: 0.15, c: [198, 219, 239] },
  { t: 0.5, c: [66, 146, 198] },
  { t: 1, c: [8, 48, 107] },
];

export const MASK_COLOR: RGB = [214, 214, 214];

/** Colour for a normalised value in [−1, 1] (clamped). */
export function divergingColor(t: number): RGB {
  const x = Math.max(-1, Math.min(1, t));
  for (let k = 1; k < STOPS.length; k++) {
    if (x <= STOPS[k].t) {
      const a = STOPS[k - 1], b = STOPS[k];
      const u = (x - a.t) / (b.t - a.t);
      return [
        Math.round(a.c[0] + u * (b.c[0] - a.c[0])),
        Math.round(a.c[1] + u * (b.c[1] - a.c[1])),
        Math.round(a.c[2] + u * (b.c[2] - a.c[2])),
      ];
    }
  }
  return STOPS[STOPS.length - 1].c;
}

export type ScaleMode = "linear" | "symlog";

export interface ColorScale {
  mode: ScaleMode;
  /** Values with |v| ≥ vMax saturate. Same units as the data. */
  vMax: number;
  /** symlog only: the scale is ~linear for |v| ≲ linThreshold, logarithmic above. */
  linThreshold: number;
}

/** Map a signed value to [−1, 1]. Monotonic, odd, saturating at ±vMax. */
export function normalize(v: number, s: ColorScale): number {
  if (!Number.isFinite(v)) return NaN;
  if (s.mode === "linear") return Math.max(-1, Math.min(1, v / s.vMax));
  const c = s.linThreshold;
  const t = Math.log1p(Math.abs(v) / c) / Math.log1p(s.vMax / c);
  return Math.sign(v) * Math.min(1, t);
}

/** Inverse of `normalize` on (−1, 1); used to place legend ticks. */
export function denormalize(t: number, s: ColorScale): number {
  if (s.mode === "linear") return t * s.vMax;
  const c = s.linThreshold;
  return Math.sign(t) * c * Math.expm1(Math.abs(t) * Math.log1p(s.vMax / c));
}
