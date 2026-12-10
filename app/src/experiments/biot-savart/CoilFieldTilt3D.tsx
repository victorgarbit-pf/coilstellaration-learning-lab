/**
 * The 3D view of Step 2.1 (open wire, then closed coil): the B_z plane seen at an angle, with the wire or coil on it
 * (its handles drag on the plane) and arrows showing the field through the plane.
 *
 * At each point of a grid on the plane, a short piece of the field line centred on it is traced in
 * the exact Biot–Savart field (`fieldLineSegment`) and drawn as a static arrow pointing along B:
 * up through the plane where B_z > 0 (blue, like the colours), down where B_z < 0 (red), curling
 * round the wire. Its length and thickness grow with |B| on the same log scale as the colours, so
 * a stronger field (near the wire, or with more current) has bigger arrows. The camera swings
 * from straight above to an angle on opening.
 *
 * Loaded lazily (Three.js).
 */

import { useEffect, useMemo, useState } from "react";
import { biotSavartFlat } from "../../physics/biotSavart";
import { Filament, distanceToFilament, filamentSegments } from "../../physics/filament";
import { fieldLineSegment, planeGrid } from "../../physics/planarFieldLines";
import { Vector3, vec3 } from "../../physics/vector3";
import { CoilViewport3D, HeatPlane, ViewCoil, ViewFieldArrow, ViewOrbit } from "../../visualization/CoilViewport3D";
import { normalize } from "../../visualization/colormap";
import { heatmapCanvas } from "../../visualization/heatmap";
import { prefersReducedMotion } from "../../visualization/motion";
import { COLOR_SCALE, GRID, MASK_DISTANCE, MAX_CURRENT } from "./WireFieldView";

/** Arrows: one per point of a 15 × 15 grid over the plane, none within 5 cm of the wire. */
const GRID_EXTENT = 0.93, GRID_N = 15, CLEARANCE = 0.05;
/** At the colour scale's top (|B| ≥ 2 mT): 2 × 5.5 cm of field line, this thickness; both fall to 0 with the log-scaled |B|. */
const MAX_HALF_LENGTH = 0.055, MAX_ARROW_SCALE = 1.4, STEPS_PER_HALF = 6;
/** Arrow colours, from the same ColorBrewer RdBu family as the plane: blue up (B_z > 0), red down. */
const UP_BLUE = "#2166ac", DOWN_RED = "#b2182b";
/** The camera's swing: from straight above (+y up on screen) to 60° from the vertical. */
const FROM: ViewOrbit = { polar: 0.001, azimuth: -Math.PI / 2, distance: 3.6 };
const TO: ViewOrbit = { polar: 1.05, azimuth: -Math.PI / 2 + 0.45, distance: 3.6 };
const SWING_MS = 1400;
/** Electron drift on screen at full current [m/s] (not to scale). */
const ELECTRON_SPEED = 0.1;

/** The polyline with extra points along each straight edge, so the drawn tube (a smooth curve through its points) keeps the straight edges the field is computed from. */
function densify(points: readonly Vector3[], closed: boolean, perEdge = 16): Vector3[] {
  const out: Vector3[] = [];
  points.forEach((a, i) => {
    if (!closed && i === points.length - 1) {
      out.push(a);
      return;
    }
    const b = points[(i + 1) % points.length];
    for (let k = 0; k < perEdge; k++) {
      const u = k / perEdge;
      out.push(vec3(a.x + u * (b.x - a.x), a.y + u * (b.y - a.y), 0));
    }
  });
  return out;
}

const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export function CoilFieldTilt3D({ coil, current, bz, distance, editable, onPointMove, onProbe, electronSpeedFactor = 1 }: {
  coil: Filament;
  current: number;
  /** B_z on the plot grid as drawn (it may trail the exact field), and the distance to the wire. */
  bz: Float64Array;
  distance: Float64Array;
  /** Show draggable handles at the vertices. */
  editable: boolean;
  onPointMove?: (index: number, x: number, y: number) => void;
  onProbe?: (p: [number, number] | null) => void;
  electronSpeedFactor?: number;
}) {
  const [orbit, setOrbit] = useState<ViewOrbit>(() => (prefersReducedMotion() ? TO : FROM));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const u = smooth((now - t0) / SWING_MS);
      setOrbit({
        polar: FROM.polar + u * (TO.polar - FROM.polar),
        azimuth: FROM.azimuth + u * (TO.azimuth - FROM.azimuth),
        distance: FROM.distance,
      });
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const heatPlane: HeatPlane = useMemo(
    () => ({
      corners: [vec3(GRID.xMin, GRID.yMin, 0), vec3(GRID.xMax, GRID.yMin, 0), vec3(GRID.xMax, GRID.yMax, 0), vec3(GRID.xMin, GRID.yMax, 0)],
      image: heatmapCanvas(bz, distance, GRID.nx, GRID.ny, MASK_DISTANCE, COLOR_SCALE),
    }),
    [bz, distance],
  );

  const fieldArrows: ViewFieldArrow[] = useMemo(() => {
    if (current === 0) return [];
    const B = (p: Vector3): Vector3 => {
      const b = biotSavartFlat(coil, current, new Float64Array([p.x, p.y, p.z]));
      return vec3(b[0], b[1], b[2]);
    };
    const segs = filamentSegments(coil);
    const dist = (p: Vector3) => distanceToFilament(segs, new Float64Array([p.x, p.y, 0]))[0];
    return planeGrid(GRID_EXTENT, GRID_N, dist, CLEARANCE).map((p) => {
      const b = B(p);
      const t = Math.min(1, normalize(Math.hypot(b.x, b.y, b.z), COLOR_SCALE)); // 0…1, log-scaled like the colours
      const half = MAX_HALF_LENGTH * t;
      return { points: half > 0 ? fieldLineSegment(B, p, half, half / STEPS_PER_HALF) : [], scale: MAX_ARROW_SCALE * t, color: b.z >= 0 ? UP_BLUE : DOWN_RED };
    });
  }, [coil, current]);

  const drawn = useMemo(() => densify(coil.points, coil.closed), [coil]);
  const coils: ViewCoil[] = useMemo(
    () => [
      {
        points: drawn,
        color: "#1a7334",
        radius: 0.014,
        closed: coil.closed,
        electrons: true,
        currentSign: Math.sign(current),
        electronSpeed: (ELECTRON_SPEED * electronSpeedFactor * Math.abs(current)) / MAX_CURRENT,
      },
    ],
    [drawn, coil.closed, current, electronSpeedFactor],
  );

  return (
    <CoilViewport3D
      coils={coils}
      heatPlane={heatPlane}
      orbit={orbit}
      showAxis={false}
      handles={editable ? coil.points : undefined}
      onHandleMove={onPointMove}
      onPlaneHover={onProbe}
      fieldArrows={fieldArrows}
      planeOpacity={0.93}
      height={560}
    />
  );
}
