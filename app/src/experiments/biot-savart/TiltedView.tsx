/**
 * The field view of Step 2.1: the B_z plane in 3D with the wire or coil on it and its
 * arrows through it (CoilFieldTilt3D, loaded lazily), the current controls, the colour legend and an
 * exact probe readout where the pointer touches the plane.
 *
 * The drawn colours trail the exact field for a moment after every change (as the flat view
 * did), so the learner sees the field respond; the readout is always exact.
 */

import { ReactNode, Suspense, lazy, useMemo, useState } from "react";
import { Slider } from "../../components/Controls";
import { BiotSavartOptions, biotSavartFlat } from "../../physics/biotSavart";
import { Filament, distanceToFilament, filamentSegments } from "../../physics/filament";
import { PlanarFieldResult } from "../../physics/planarField";
import { ColorLegend } from "../../visualization/ColorLegend";
import { formatSI } from "../../visualization/format";
import { useEasedArray } from "../../visualization/useEasedArray";
import { COLOR_SCALE, FIELD_LAG_TAU, MAX_CURRENT } from "./WireFieldView";

const CoilFieldTilt3D = lazy(() => import("./CoilFieldTilt3D").then((m) => ({ default: m.CoilFieldTilt3D })));

export function TiltedView(props: {
  coil: Filament;
  current: number;
  /** The exact field of `coil` carrying `current`. */
  field: PlanarFieldResult;
  options: BiotSavartOptions;
  currentMag: number;
  onCurrentMag: (v: number) => void;
  onReverse: () => void;
  onReset: () => void;
  /** Draggable handles at the vertices (default true). */
  editable?: boolean;
  onPointMove?: (index: number, x: number, y: number) => void;
  electronSpeedFactor?: number;
  /** Shown under the view when the pointer is not on the plane. */
  hint: ReactNode;
  below?: ReactNode;
}) {
  const { coil, current, field, options } = props;
  const [probe, setProbe] = useState<[number, number] | null>(null);
  const bz = useEasedArray(field.bz, FIELD_LAG_TAU, 1e-5 * COLOR_SCALE.vMax);

  // Exact field at the probe (not interpolated from the grid).
  const probeInfo = useMemo(() => {
    if (!probe) return null;
    const p = new Float64Array([probe[0], probe[1], 0]);
    return { d: distanceToFilament(filamentSegments(coil), p)[0], bz: biotSavartFlat(coil, current, p, options)[2] };
  }, [probe, coil, current, options]);

  return (
    <div className="viz">
      <div className="viewport-wrap">
      <Suspense fallback={<p className="hint">Loading the 3D view…</p>}>
        <CoilFieldTilt3D
          coil={coil}
          current={current}
          bz={bz}
          distance={field.distance}
          editable={props.editable ?? true}
          onPointMove={props.onPointMove}
          onProbe={setProbe}
          electronSpeedFactor={props.electronSpeedFactor}
        />
      </Suspense>
        <div className="plot-overlay" style={{ top: 8, right: 8 }}>
          <Slider label={<>Current |I|</>} value={props.currentMag} min={0} max={MAX_CURRENT} step={10} onChange={props.onCurrentMag} display={`${props.currentMag} A`} />
          <button type="button" onClick={props.onReverse}>
            ⇄ Reverse
          </button>
          <button type="button" onClick={props.onReset}>
            Reset
          </button>
        </div>
      </div>
      <ColorLegend scale={COLOR_SCALE} displayFactor={1e3} label="Bz [mT] in the plane — blue: out of the plane (up), red: into it (down)" />
      <p className="electron-legend muted">
        <i aria-hidden="true" /> electrons, drifting opposite to the current I (speed not to scale) · arrows: the field B
        through the plane, blue going up, red going down, bigger where it is stronger (log scale, like the colours)
      </p>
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
          </>
        ) : (
          <span className="muted">{props.hint}</span>
        )}
      </div>
      {props.below}
    </div>
  );
}
