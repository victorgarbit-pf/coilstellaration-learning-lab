/**
 * 2D field-plane view.
 *
 * Canvas layer: B_z heatmap (lightened).
 * SVG layers: axes, wire, drifting electrons, control points, probe cursor.
 * HTML overlay: optional controls pinned to the top-right corner inside the plot frame.
 *
 * This component only renders and reports pointer interactions in world coordinates;
 * it never computes physics.
 */

import { MouseEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Filament } from "../physics/filament";
import { PlanarFieldResult } from "../physics/planarField";
import { ColorScale } from "./colormap";
import { ElectronFlow } from "./ElectronFlow";
import { heatmapCanvas } from "./heatmap";
import { useElementSize } from "./useElementSize";
import { Viewport, niceTicks, pxToWorld, worldToPx } from "./viewport";

const MARGIN = { left: 52, right: 14, top: 14, bottom: 44 };
/** Heatmap opacity over white: keeps the wire and overlays readable. */
const HEATMAP_ALPHA = 0.7;

export interface FieldPlane2DProps {
  field: PlanarFieldResult;
  /** Nodes closer than this to the wire [m] are drawn as masked. */
  maskDistance: number;
  scale: ColorScale;
  wire: Filament;
  /** Current as a signed fraction of its maximum (+: first vertex → last). Drives the electrons. */
  flow: number;
  selectedIndex: number | null;
  probe: [number, number] | null;
  /** Draw draggable control points at the wire vertices (default true). */
  showControlPoints?: boolean;
  /** Reference outline (closed), in world coordinates [m]; drawn dark and dashed. */
  target?: [number, number][] | null;
  /** Controls drawn inside the plot frame, top-right (e.g. the current slider). */
  overlay?: ReactNode;
  onPointMove: (index: number, x: number, y: number) => void;
  onSelect: (index: number | null) => void;
  onProbe: (p: [number, number] | null) => void;
}

type DragTarget = { kind: "point"; index: number } | null;

export function FieldPlane2D(props: FieldPlane2DProps) {
  const { field, maskDistance, scale, wire, flow, selectedIndex, probe, overlay, target, showControlPoints = true } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width } = useElementSize(containerRef);
  const [drag, setDrag] = useState<DragTarget>(null);

  const g = field.grid;
  const plotSize = Math.max(0, width - MARGIN.left - MARGIN.right);
  const height = plotSize + MARGIN.top + MARGIN.bottom;
  const vp: Viewport = useMemo(
    () => ({
      left: MARGIN.left, top: MARGIN.top, width: plotSize, height: plotSize,
      xMin: g.xMin, xMax: g.xMax, yMin: g.yMin, yMax: g.yMax,
    }),
    [plotSize, g.xMin, g.xMax, g.yMin, g.yMax],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || plotSize <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Heatmap: one image pixel per node, pixel centres on node positions.
    const off = heatmapCanvas(field.bz, field.distance, g.nx, g.ny, maskDistance, scale);

    const cellW = vp.width / (g.nx - 1);
    const cellH = vp.height / (g.ny - 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(vp.left, vp.top, vp.width, vp.height);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(vp.left, vp.top, vp.width, vp.height);
    ctx.globalAlpha = HEATMAP_ALPHA;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, vp.left - cellW / 2, vp.top - cellH / 2, vp.width + cellW, vp.height + cellH);
    ctx.globalAlpha = 1;
    ctx.restore();
  }, [field, maskDistance, scale, width, height, plotSize, vp, g.nx, g.ny]);

  const toWorld = (e: MouseEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = pxToWorld(vp, e.clientX - r.left, e.clientY - r.top);
    return [Math.max(g.xMin, Math.min(g.xMax, x)), Math.max(g.yMin, Math.min(g.yMax, y))];
  };
  const inPlot = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    return px >= vp.left && px <= vp.left + vp.width && py >= vp.top && py <= vp.top + vp.height;
  };
  const startDrag = (dragTarget: DragTarget) => (e: React.PointerEvent<SVGElement>) => {
    e.stopPropagation();
    (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
    setDrag(dragTarget);
  };

  const pts = wire.points.map((p) => worldToPx(vp, p.x, p.y));
  const ticks = niceTicks(g.xMin, g.xMax, 4);

  return (
    <div ref={containerRef} className="field-plane" style={{ height }}>
      <canvas ref={canvasRef} style={{ width, height }} />
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Heatmap of the out-of-plane magnetic field B_z with the wire and its control points"
        onPointerMove={(e) => {
          const [x, y] = toWorld(e);
          if (drag?.kind === "point") props.onPointMove(drag.index, x, y);
          props.onProbe(inPlot(e) ? [x, y] : null);
        }}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => drag === null && props.onProbe(null)}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && inPlot(e)) props.onSelect(null);
        }}
      >
        {/* frame and axes */}
        <rect x={vp.left} y={vp.top} width={vp.width} height={vp.height} className="frame" pointerEvents="none" />
        {ticks.map((t) => {
          const [px] = worldToPx(vp, t, 0);
          const [, py] = worldToPx(vp, 0, t);
          return (
            <g key={t} className="tick" pointerEvents="none">
              <line x1={px} x2={px} y1={vp.top + vp.height} y2={vp.top + vp.height + 5} />
              <text x={px} y={vp.top + vp.height + 18} textAnchor="middle">{t}</text>
              <line x1={vp.left - 5} x2={vp.left} y1={py} y2={py} />
              <text x={vp.left - 8} y={py + 4} textAnchor="end">{t}</text>
            </g>
          );
        })}
        <text className="axis-label" x={vp.left + vp.width / 2} y={height - 6} textAnchor="middle">x [m]</text>
        <text className="axis-label" transform={`translate(14 ${vp.top + vp.height / 2}) rotate(-90)`} textAnchor="middle">
          y [m]
        </text>
        <g className="z-indicator" transform={`translate(${vp.left + 16} ${vp.top + 16})`} pointerEvents="none">
          <circle r={7} />
          <circle r={1.8} className="dot" />
          <text x={12} y={4}>z out of screen</text>
        </g>

        {target && target.length > 2 && (
          <g className="target-outline" pointerEvents="none">
            <polygon points={target.map(([x, y]) => worldToPx(vp, x, y).join(",")).join(" ")} />
          </g>
        )}

        {/* wire */}
        <polyline
          className="wire"
          points={(wire.closed ? [...pts, pts[0]] : pts).map((p) => p.join(",")).join(" ")}
          pointerEvents="none"
        />
        <ElectronFlow points={pts} closed={wire.closed} flow={flow} />
        {showControlPoints && pts.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={selectedIndex === i ? 8 : 6.5}
            className={`control-point${selectedIndex === i ? " selected" : ""}`}
            onPointerDown={(e) => {
              startDrag({ kind: "point", index: i })(e);
              props.onSelect(i);
            }}
          >
            <title>Control point {i + 1} — drag to move</title>
          </circle>
        ))}

        {/* probe */}
        {probe && drag === null && (() => {
          const [px, py] = worldToPx(vp, probe[0], probe[1]);
          return (
            <g className="probe" pointerEvents="none">
              <line x1={px - 9} x2={px + 9} y1={py} y2={py} />
              <line x1={px} x2={px} y1={py - 9} y2={py + 9} />
            </g>
          );
        })()}
      </svg>
      {overlay && plotSize > 0 && (
        <div className="plot-overlay" style={{ top: vp.top + 8, right: MARGIN.right + 8 }}>
          {overlay}
        </div>
      )}
    </div>
  );
}
