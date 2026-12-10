/** Mapping between world coordinates (metres, y up) and screen pixels (y down). */

export interface Viewport {
  /** Plot area in pixels, relative to the drawing surface. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** World extent shown in the plot area. */
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const worldToPx = (v: Viewport, x: number, y: number): [number, number] => [
  v.left + ((x - v.xMin) / (v.xMax - v.xMin)) * v.width,
  v.top + ((v.yMax - y) / (v.yMax - v.yMin)) * v.height,
];

export const pxToWorld = (v: Viewport, px: number, py: number): [number, number] => [
  v.xMin + ((px - v.left) / v.width) * (v.xMax - v.xMin),
  v.yMax - ((py - v.top) / v.height) * (v.yMax - v.yMin),
];

/** "Nice" tick values (1, 2, 5 × 10^k spacing) covering [min, max]. */
export function niceTicks(min: number, max: number, approxCount = 5): number[] {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / approxCount;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  }
  return ticks;
}
