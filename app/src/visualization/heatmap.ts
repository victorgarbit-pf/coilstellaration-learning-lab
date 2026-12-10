/** Heatmap image of a node-centred 2D field: one pixel per node, row 0 at the top (y = yMax). */

import { ColorScale, MASK_COLOR, divergingColor, normalize } from "./colormap";

export function heatmapCanvas(
  values: Float64Array,
  distance: Float64Array | null,
  nx: number,
  ny: number,
  maskDistance: number,
  scale: ColorScale,
  /** Leave masked nodes transparent instead of grey. */
  transparentMask = false,
): HTMLCanvasElement {
  const img = new ImageData(nx, ny);
  for (let j = 0; j < ny; j++) {
    const row = ny - 1 - j;
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const masked = distance !== null && distance[k] < maskDistance;
      const t = masked ? NaN : normalize(values[k], scale);
      const c = Number.isNaN(t) ? MASK_COLOR : divergingColor(t);
      const o = 4 * (row * nx + i);
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = transparentMask && Number.isNaN(t) ? 0 : 255;
    }
  }
  const off = document.createElement("canvas");
  off.width = nx;
  off.height = ny;
  off.getContext("2d")!.putImageData(img, 0, 0);
  return off;
}

/**
 * A node-centred heatmap image (from heatmapCanvas, n × n) upscaled with smoothing onto a
 * size × size canvas and cut along a closed polygon given in unit coordinates (u right, v up,
 * both in [0, 1]); outside the polygon the canvas is transparent. Used for the cut plane of
 * Step 2.3, coloured only inside the selected coil, with a smooth edge.
 */
export function clippedHeatmap(src: HTMLCanvasElement, n: number, polygon: readonly [number, number][], size: number): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = out.height = size;
  const ctx = out.getContext("2d")!;
  ctx.beginPath();
  polygon.forEach(([u, v], i) => (i === 0 ? ctx.moveTo(u * size, (1 - v) * size) : ctx.lineTo(u * size, (1 - v) * size)));
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  const cell = size / (n - 1); // node-centred: outer node centres sit on the edges
  ctx.drawImage(src, -cell / 2, -cell / 2, size + cell, size + cell);
  return out;
}
