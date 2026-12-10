/**
 * The winding surface unrolled flat over one field period: ζ across, θ up. Coloured by the
 * single-valued current potential Φ_sv (red–blue, as the 3D winding surface), with, optionally,
 * contour lines of the total potential (the current's streamlines) and the exported contours
 * that became coils.
 * Rendering only.
 */

import { useEffect, useMemo, useRef } from "react";
import { PotentialGrid } from "../../physics/regcoil";
import { marchingSquares } from "../../visualization/contours";
import { useElementSize } from "../../visualization/useElementSize";
import { ColorLegend } from "../../visualization/ColorLegend";
import { LEVELS, NFP, NT, NZ, SPAN, contourData, potentialColor, potentialScale } from "./regcoilData";

const M = { left: 52, right: 20, top: 8, bottom: 36 };

export function PotentialMap({ grid, streamlines = true, coils = null, label }: {
  grid: PotentialGrid;
  streamlines?: boolean;
  /** (ζ, θ) polylines of the contours cut into coils; `stored` = kept as one of the unique coils. */
  coils?: { pieces: [number, number][][]; stored: boolean }[] | null;
  label: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width } = useElementSize(wrap);
  const W = Math.max(0, Math.min(width, 560) - M.left - M.right);
  const H = Math.round(W * 0.6);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || W <= 0) return;
    const img = new ImageData(NZ, NT);
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NT; i++) {
        const c = potentialColor(grid.phiSv[j * NT + i]);
        const o = 4 * ((NT - 1 - i) * NZ + j); // row 0 = top = θ max
        img.data.set([c[0], c[1], c[2], 255], o);
      }
    }
    const off = document.createElement("canvas");
    off.width = NZ;
    off.height = NT;
    off.getContext("2d")!.putImageData(img, 0, 0);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [grid, W, H]);

  // Grid index → pixel: x = ζ index (0..NZ), y = θ index (0..NT), θ up.
  const px = (i: number) => M.left + (i / NZ) * W;
  const py = (j: number) => M.top + H - (j / NT) * H;
  const lines = useMemo(() => {
    if (!streamlines) return "";
    const data = contourData(grid);
    return LEVELS.flatMap((lv) => marchingSquares(data, NZ + 1, NT + 1, lv))
      .map(([i0, j0, i1, j1]) => `M${px(i0).toFixed(1)},${py(j0).toFixed(1)}L${px(i1).toFixed(1)},${py(j1).toFixed(1)}`)
      .join("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, streamlines, W, H]);

  const zx = (z: number) => M.left + (z / SPAN) * W;
  const ty = (t: number) => M.top + H - (t / (2 * Math.PI)) * H;
  const periodDeg = 360 / NFP;

  return (
    <div ref={wrap} className="surface-map potential-map">
      <div style={{ position: "relative", width: W + M.left + M.right, height: H + M.top + M.bottom }} role="img" aria-label={label}>
        <canvas ref={canvasRef} style={{ position: "absolute", left: M.left, top: M.top, width: W, height: H }} />
        <svg width={W + M.left + M.right} height={H + M.top + M.bottom} style={{ position: "absolute", left: 0, top: 0 }} aria-hidden="true">
          <rect x={M.left} y={M.top} width={W} height={H} className="frame" />
          {lines && <path d={lines} className="streamline" />}
          {coils?.map((c, k) =>
            c.pieces.map((p, m) => (
              <polyline key={`${k}-${m}`} points={p.map(([z, t]) => `${zx(z).toFixed(1)},${ty(t).toFixed(1)}`).join(" ")} className={c.stored ? "map-coil" : "map-coil image"} />
            )),
          )}
          {[0, periodDeg / 2, periodDeg].map((t) => (
            <g key={`x${t}`} className="tick">
              <line x1={M.left + (t / periodDeg) * W} x2={M.left + (t / periodDeg) * W} y1={M.top + H} y2={M.top + H + 4} />
              <text x={M.left + (t / periodDeg) * W} y={M.top + H + 16} textAnchor="middle">{t}°</text>
            </g>
          ))}
          {[0, 90, 180, 270, 360].map((t) => (
            <g key={`y${t}`} className="tick">
              <line x1={M.left - 4} x2={M.left} y1={M.top + H - (t / 360) * H} y2={M.top + H - (t / 360) * H} />
              <text x={M.left - 7} y={M.top + H - (t / 360) * H + 4} textAnchor="end">{t}°</text>
            </g>
          ))}
          <text className="axis-label" x={M.left + W / 2} y={H + M.top + M.bottom - 4} textAnchor="middle">ζ, around the torus (one field period)</text>
          <text className="axis-label" transform={`translate(12 ${M.top + H / 2}) rotate(-90)`} textAnchor="middle">θ, round the surface</text>
        </svg>
      </div>
    </div>
  );
}

/** Legend for the Φ_sv colours, in kA. */
export function PotentialLegend() {
  return <ColorLegend scale={potentialScale()} displayFactor={1e-3} label="Current potential Φ_sv [kA]: the part REGCOIL solves for" />;
}
