/**
 * Shared pieces of the 2D Biot–Savart steps (2.1 wire and coil, 2.2 Fourier coil; 3.1 reuses them):
 * grid and colour constants, the field computation hook, the plot column, and the
 * collapsed "Numerical details" panel.
 *
 * State (vertices, current) → physics (planarFieldOnGrid, biotSavartFlat) → views.
 * All physics lives in src/physics; this file only wires state to it and renders.
 */

import { ReactNode, useEffect, useMemo, useState } from "react";
import { CodeBlock } from "../../components/CodeBlock";
import { Segmented, Slider } from "../../components/Controls";
import { BiotSavartMethod, BiotSavartOptions, biotSavartFlat } from "../../physics/biotSavart";
import { Filament, distanceToFilament, filamentLength, filamentSegments } from "../../physics/filament";
import { Grid2D, PlanarFieldResult, planarFieldOnGrid } from "../../physics/planarField";
import { ColorLegend } from "../../visualization/ColorLegend";
import { ColorScale } from "../../visualization/colormap";
import { FieldPlane2D } from "../../visualization/FieldPlane2D";
import { formatSI } from "../../visualization/format";
import { useEasedArray } from "../../visualization/useEasedArray";

const DOMAIN = 1; // plot spans [−DOMAIN, DOMAIN]² metres
/** Nodes closer than this to the wire are masked: the ideal-filament field diverges there. */
export const MASK_DISTANCE = 0.015; // m
/** Grid nodes per axis (odd, so x = 0 and y = 0 are nodes). */
export const RESOLUTION = 161;
/**
 * Fixed colour scale: symmetric log, saturating at ±2 mT, logarithmic down to about 50 µT (1.6
 * decades) and linear below. A wider range (down to 2 µT, three decades) showed the far field but
 * squeezed the inside of a coil (about 0.3–1 mT) into one shade, so reshaping the coil barely
 * changed the picture there (reviewer comment); this range spends the colours on the coil's
 * inside. Fixed rather than auto-scaled so that changing the current visibly changes the picture.
 */
export const COLOR_SCALE: ColorScale = { mode: "symlog", vMax: 2e-3, linThreshold: 5e-5 };
export const GRID: Grid2D = { xMin: -DOMAIN, xMax: DOMAIN, yMin: -DOMAIN, yMax: DOMAIN, nx: RESOLUTION, ny: RESOLUTION };
/** Top of the current slider [A]. The electrons' drift speed is scaled to it. */
export const MAX_CURRENT = 1000;

export interface NumericsState {
  method: BiotSavartMethod;
  subdivisions: number;
}
export const DEFAULT_NUMERICS: NumericsState = { method: "segment", subdivisions: 4 };

/** B_z on the plot grid, recomputed whenever the wire, current or numerics change. */
export function useWireField(wire: Filament, current: number, numerics: NumericsState) {
  const options: BiotSavartOptions = useMemo(
    () => ({ method: numerics.method, subdivisions: numerics.subdivisions }),
    [numerics.method, numerics.subdivisions],
  );
  return useMemo(() => {
    const t0 = performance.now();
    const field = planarFieldOnGrid(wire, current, GRID, options);
    return { field, options, computeMs: performance.now() - t0 };
  }, [wire, current, options]);
}

/** Time constant [s] of the drawn colours' lag behind the exact values (a visual effect). */
export const FIELD_LAG_TAU = 0.15;

/** In-plot current controls. Omit for a step with nothing to adjust. */
export interface CurrentControls {
  currentMag: number;
  onCurrentMag: (v: number) => void;
  onReverse: () => void;
  onReset: () => void;
}

/** What the heatmap shows instead of B_z, e.g. a difference with a target. */
export interface DisplayOverride {
  values: Float64Array;
  scale: ColorScale;
  /** Factor from data to legend units. */
  displayFactor: number;
  legend: string;
}

interface WireFieldViewProps {
  wire: Filament;
  current: number;
  controls?: CurrentControls;
  onPointMove?: (index: number, x: number, y: number) => void;
  /** The exact field of `wire` carrying `current`. */
  field: PlanarFieldResult;
  options: BiotSavartOptions;
  /** Show this instead of B_z (default: B_z). */
  display?: DisplayOverride;
  /** Shown under the plot when the pointer is not over it. */
  hint: ReactNode;
  /** Optional reference outline [m], drawn dark and dashed. */
  target?: [number, number][] | null;
  /** Extra legend entries under the colour bar. */
  legendExtra?: ReactNode;
  /** For smooth (finely sampled) curves: hide the vertices. */
  smoothCurve?: boolean;
  /** Content under the plot, e.g. the step's simplifications. */
  below?: ReactNode;
}

/**
 * The visualisation column (right on wide screens): heatmap with in-plot current controls, legend and probe readout.
 * The drawn colours trail the exact values for a moment after every change, so the learner
 * sees the field respond; the probe readout is always exact.
 */
export function WireFieldView(props: WireFieldViewProps) {
  const { wire, current, field, options } = props;
  const [selected, setSelected] = useState<number | null>(null);
  const [probe, setProbe] = useState<[number, number] | null>(null);

  const scale = props.display?.scale ?? COLOR_SCALE;
  const lagged = useEasedArray(props.display?.values ?? field.bz, FIELD_LAG_TAU, 1e-5 * scale.vMax);
  const shown = useMemo(() => ({ ...field, bz: lagged }), [field, lagged]);
  const c = props.controls;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Exact field at the probe position (not interpolated from the grid).
  const probeInfo = useMemo(() => {
    if (!probe) return null;
    const p = new Float64Array([probe[0], probe[1], 0]);
    const d = distanceToFilament(filamentSegments(wire), p)[0];
    const bz = biotSavartFlat(wire, current, p, options)[2];
    const bzExact = options.method === "midpoint" ? biotSavartFlat(wire, current, p)[2] : bz;
    return { d, bz, bzExact };
  }, [probe, wire, current, options]);

  return (
    <div className="viz">
      <FieldPlane2D
        field={shown}
        maskDistance={MASK_DISTANCE}
        scale={scale}
        wire={wire}
        flow={current / MAX_CURRENT}
        selectedIndex={selected}
        probe={probe}
        target={props.target}
        showControlPoints={!props.smoothCurve}
        overlay={
          c && (
            <>
              <Slider
                label={<>Current |I|</>}
                value={c.currentMag}
                min={0}
                max={MAX_CURRENT}
                step={10}
                onChange={c.onCurrentMag}
                display={`${c.currentMag} A`}
              />
              <button type="button" onClick={c.onReverse}>
                ⇄ Reverse
              </button>
              <button type="button" onClick={c.onReset}>
                Reset
              </button>
            </>
          )
        }
        onPointMove={props.onPointMove ?? (() => {})}
        onSelect={setSelected}
        onProbe={setProbe}
      />
      <ColorLegend
        scale={scale}
        displayFactor={props.display?.displayFactor ?? 1e3}
        label={props.display?.legend ?? "Bz [mT] — blue: out of the screen, red: into the screen"}
      />
      <p className="electron-legend muted">
        <i aria-hidden="true" /> electrons, drifting opposite to the current I (speed not to scale)
      </p>
      {props.legendExtra}
      <div className="readout" aria-live="polite">
        {probeInfo ? (
          <>
            <span>
              probe ({probe![0].toFixed(3)}, {probe![1].toFixed(3)}) m
            </span>
            <span>
              B<sub>z</sub> = <strong>{formatSI(probeInfo.bz, "T", 4)}</strong>
            </span>
            <span>distance to wire = {formatSI(probeInfo.d, "m", 3)}</span>
            {options.method === "midpoint" && Number.isFinite(probeInfo.bzExact) && (
              <span className="muted">
                quadrature error vs exact: {(100 * Math.abs((probeInfo.bz - probeInfo.bzExact) / probeInfo.bzExact)).toPrecision(2)}%
              </span>
            )}
          </>
        ) : (
          <span className="muted">{props.hint}</span>
        )}
      </div>
      {props.below}
    </div>
  );
}

interface NumericalDetailsProps {
  numerics: NumericsState;
  onNumerics: (n: NumericsState) => void;
  wire: Filament;
  field: PlanarFieldResult;
  computeMs: number;
  /** Extra rows for the diagnostics list. */
  extra?: ReactNode;
}

/** Collapsed panel: integration method, the superposition loop, and diagnostics. */
export function NumericalDetails({ numerics, onNumerics, wire, field, computeMs, extra }: NumericalDetailsProps) {
  const { method, subdivisions } = numerics;
  const name = wire.closed ? "coil" : "wire";
  const pairs = wire.closed
    ? `zip(coil, coil[1:] + coil[:1])  # closed: the last vertex joins the first`
    : `zip(wire[:-1], wire[1:])        # open: no closing segment`;
  const methodLine =
    method === "segment"
      ? "segment_field(a, b, current, points)  # exact"
      : `midpoint_sum(a, b, current, points, k=${subdivisions})`;
  const code = `
def biot_savart(${name}, current, points):
    B = zeros((len(points), 3))
    for a, b in ${pairs}:
        B += ${methodLine}
    return B`;
  const nSeg = wire.closed ? wire.points.length : wire.points.length - 1;

  return (
    <details className="panel-section details">
      <summary>Numerical details</summary>
      <Segmented
        label="Integration"
        value={method}
        options={[
          { value: "segment", label: "Exact per segment" },
          { value: "midpoint", label: "Midpoint sum" },
        ]}
        onChange={(m) => onNumerics({ ...numerics, method: m })}
      />
      {method === "midpoint" && (
        <Slider
          label="Sub-pieces per segment"
          value={subdivisions}
          min={1}
          max={32}
          step={1}
          onChange={(k) => onNumerics({ ...numerics, subdivisions: k })}
          display={String(subdivisions)}
        />
      )}
      <CodeBlock code={code} label={`The ${name} is a chain of straight segments; their fields add up`} />
      <ul className="bullets hint">
        <li><b>Exact per segment</b>: closed-form field of a straight segment. For this polyline the only error is rounding.</li>
        <li><b>Midpoint sum</b>: textbook Riemann sum. Accurate only where the distance to the wire is much larger than the sub-piece length. Hover near the wire to see the error.</li>
      </ul>
      <dl className="diagnostics">
        <dt>Evaluation points</dt>
        <dd>{(GRID.nx * GRID.ny).toLocaleString("en")}</dd>
        <dt>Segments · {name} length</dt>
        <dd>
          {nSeg} · {filamentLength(wire).toFixed(3)} m
        </dd>
        {extra}
        <dt>Compute time</dt>
        <dd>{computeMs.toFixed(1)} ms</dd>
        <dt>
          max |B<sub>x</sub>|, |B<sub>y</sub>| in plane
        </dt>
        <dd>{field.maxInPlaneComponent === 0 ? "0 (exactly, as expected)" : formatSI(field.maxInPlaneComponent, "T")}</dd>
      </dl>
    </details>
  );
}
