/**
 * Step 2.3: a real CoilStellaration coilset in 3D, built from its 6 stored coils by its two
 * symmetries.
 *
 * The coilset is the curated example's refined (DESC) coilset. It stores 6 coils; the sweep
 * shows how the other 30 follow, as in DESC's `CoilSet` (rule in docs/architecture.md, tested in
 * coilset.test.ts):
 *  1. the 6 stored coils (half a field period);
 *  2. stellarator symmetry: each stored coil flips into its mirror image (reflection through the
 *     plane φ = π/NFP, then z → −z, which is the same as a half turn about the horizontal line in
 *     that plane; the animation plays that half turn), giving 12 coils, one field period;
 *  3. field periods: that block of 12 is copied around the torus one period at a time, 12 → 24 → 36
 *     (NFP = 3).
 * The field is the same Biot–Savart operator summed over the finished coils, shown on a surface
 * stretched across one of the 6 stored coils like a soap film (`spanningSurface`: the coil's plane,
 * bent toroidally to meet the wavy coil all round), in 3D and seen face on in (R, Z), inside that
 * coil only, on a log colour scale: B·n, the field through that surface.
 *
 * To make the two symmetries visible (reviewer comment), the view also draws, in grey:
 *  - always, the plasma's centre line (the "spine"): the middle of the cross-sections of the
 *    boundary these coils were made for (`boundaryCentreLine`, its m = 0 terms; not the magnetic axis);
 *  - during stage 1, the symmetry plane φ = π/NFP and the line of the half turn (in that plane, at
 *    z = 0), which the centre line crosses;
 *  - from stage 2, the vertical axis the period block turns about, and each field period as a
 *    see-through "cake slice" (walls on the period's boundaries φ = 2πk/NFP, inner, outer, top and
 *    bottom): the slice being copied turns with its coils, the slices in place stay faint.
 * Once all 36 coils are in place these construction guides (and the z axis) are removed: the
 * finished coilset is shown with only the centre line.
 */

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { CodeBlock } from "../../components/CodeBlock";
import { Section, Segmented } from "../../components/Controls";
import { Equation } from "../../components/Equation";
import { NextStepButton, StepNav } from "../../components/NextStepButton";
import { Remember } from "../../components/Remember";
import { OperatorFlow } from "../../components/OperatorFlow";
import coilsetFile from "../../data/coilset_DaHxuDio4kswuPXTzRn9E97.json";
import exampleFile from "../../data/example_DPT3MjzMbmJw5VV2mUrWrmQ.json";
import { CurrentCarryingFilament, biotSavartSum } from "../../physics/biotSavart";
import { CoilsetData, ExpandedCoil, asFilaments, expandCoilset, rotateZ, stellaratorFlip } from "../../physics/coilset";
import { SpanningSurface, spanningSurface } from "../../physics/spanningSurface";
import { distanceToFilament, filamentSegments } from "../../physics/filament";
import { BoundaryData, boundaryCentreLine } from "../../physics/surface";
import { Vector3, packPoints, vec3 } from "../../physics/vector3";
import { ColorScale, divergingColor } from "../../visualization/colormap";
import { CoilViewport3D, HeatPlane, ViewCoil, ViewPlane } from "../../visualization/CoilViewport3D";
import { CrossSection2D, CrossingOutline } from "../../visualization/CrossSection2D";
import { clippedHeatmap, heatmapCanvas } from "../../visualization/heatmap";
import { prefersReducedMotion } from "../../visualization/motion";

const COILSET = coilsetFile.coilset as CoilsetData;
const PROVENANCE = coilsetFile.provenance;
const N_FULL = (COILSET.coil_x_n[0].length - 1) / 2;
const N_UNIQUE = COILSET.coil_x_n.length;
const COIL_OPTIONS = Array.from({ length: N_UNIQUE }, (_, i) => ({ value: String(i), label: String(i + 1) }));
const NFP = COILSET.n_field_periods;
const PERIOD_COILS = 2 * N_UNIQUE;
const TOTAL_COILS = PERIOD_COILS * NFP;
const DRAW_SAMPLES = 256; // points per coil for drawing
/** Points per coil for the surface's field: about 1% from the exact field, fine for colours. */
const FIELD_SAMPLES = 64;
/** Square window covering every coil (R 0.49–1.36 m, |Z| ≤ 0.43 m). */
const PLANE = { rMin: 0.4, rMax: 1.45, zMin: -0.525, zMax: 0.525, n: 51 };
/** Pixels of the 3D surface's texture (the heatmap is upscaled with smoothing, then cut along the coil). */
const TEXTURE_SIZE = 512;

/**
 * Colours: log scale. Across a coil |B·n| spans only a factor of a few (about 0.8–3.6 T between
 * the 5th and 99th percentiles, measured), so each view takes its own range, from the 5th to the
 * 99th percentile of |B·n| inside the selected coil (3 cm or more from any wire), and spreads
 * log|B·n| over the whole light-to-dark blue ramp (blue = magnetic field). With the dataset's
 * currents the field goes through every coil's surface toward −φ (clockwise seen from above)
 * almost everywhere, at every stage of the sweep (checked on the 51×51 grid: in stored coils 1–5's
 * views 1–3 points go the other way, all within 2 mm of a wire; in coil 6's, 8 points, all within
 * 5 cm; those are drawn red). The legend shows the range.
 */
type Band = { lo: number; hi: number };
/** Lightest shade used (as a fraction of the diverging map's half), so the low end is still tinted. */
const BAND_FLOOR = 0.12;
/** Surface points this close to a wire are left out of the percentiles (the field diverges). */
const BAND_MIN_DISTANCE = 0.03; // m
const PLANE_SCALE: ColorScale = { mode: "linear", vMax: 1, linThreshold: 0 };
/**
 * B_φ → position on the diverging map, in [−1, 1]: log|B_φ| stretched over the band. The map's
 * blue half is the field's own direction here, toward −φ; toward +φ goes on the red half.
 */
function bandValue(b: number, band: Band): number {
  const a = Math.abs(b);
  const u = a <= band.lo ? 0 : Math.min(1, Math.log(a / band.lo) / Math.log(band.hi / band.lo));
  return -Math.sign(b) * (BAND_FLOOR + (1 - BAND_FLOOR) * u);
}
function percentile(sorted: readonly number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
}
/** Even–odd rule: is (r, z) inside the closed polygon? */
function insidePolygon(r: number, z: number, poly: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ri, zi] = poly[i], [rj, zj] = poly[j];
    if (zi > z !== zj > z && r < ((rj - ri) * (z - zi)) / (zj - zi) + ri) inside = !inside;
  }
  return inside;
}

/** The colour key for this view's band: the blue ramp, light to dark, with log-spaced values. */
function BandLegend({ band }: { band: Band }) {
  const W = 220, H = 10;
  const stops = Array.from({ length: 17 }, (_, k) => k / 16);
  const ramp = (sign: number, id: string) => (
    <linearGradient id={id}>
      {stops.map((u) => (
        <stop key={u} offset={u} stopColor={`rgb(${divergingColor(sign * (BAND_FLOOR + (1 - BAND_FLOOR) * u)).join(",")})`} />
      ))}
    </linearGradient>
  );
  const fmt = (v: number) => v.toFixed(v < 1 ? 2 : 1);
  return (
    <figure className="legend band-legend">
      <figcaption>|B·n| [T], the field through the surface across the coil, on a log scale, in this view:</figcaption>
      <svg width={W + 330} height={H + 26} viewBox={`0 0 ${W + 330} ${H + 26}`}>
        <defs>{ramp(1, "band-blue")}</defs>
        <rect x={0} y={2} width={W} height={H} fill="url(#band-blue)" stroke="var(--grey-400)" strokeWidth={0.5} />
        <text x={W + 8} y={H + 1} className="band-label">the field points toward −φ (clockwise seen from above)</text>
        <text x={0} y={H + 22} className="band-tick">≤ {fmt(band.lo)}</text>
        <text x={W / 2} y={H + 22} textAnchor="middle" className="band-tick">{fmt(Math.sqrt(band.lo * band.hi))}</text>
        <text x={W} y={H + 22} textAnchor="end" className="band-tick">≥ {fmt(band.hi)}</text>
      </svg>
    </figure>
  );
}

/**
 * The sweep's timeline, t from 0 to NFP: t = 0 shows the stored coils; 0 → 1 flips them into their
 * mirror images; k → k + 1 (k ≥ 1) turns one more copy of the period block round the axis into
 * place, so the count goes 12 → 24 → 36 without skipping a period.
 */
const STAGES = Array.from({ length: NFP + 1 }, (_, k) => k);
const HOLD_MS = 1100, FLIP_MS = 1800, COPY_MS = 1600;
/** Keyframes (ms, t): hold, flip, then for each further period a hold and a copy. */
const KEYS: [number, number][] = (() => {
  const k: [number, number][] = [[0, 0], [HOLD_MS, 0], [HOLD_MS + FLIP_MS, 1]];
  for (let s = 1; s < NFP; s++) {
    const end = k[k.length - 1][0];
    k.push([end + HOLD_MS, s], [end + HOLD_MS + COPY_MS, s + 1]);
  }
  return k;
})();
const TIMELINE = KEYS[KEYS.length - 1][0];
function timelineT(ms: number): number {
  for (let i = 1; i < KEYS.length; i++) {
    const [m0, t0] = KEYS[i - 1], [m1, t1] = KEYS[i];
    if (ms < m1) return t0 + ((t1 - t0) * (ms - m0)) / (m1 - m0);
  }
  return NFP;
}
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

const COLORS = { selected: "#0f4d22", stored: "#1a7334", mirrored: "#74b98a", copies: "#c6e2cf" };

/**
 * Grey guides (reference colour). The boundary is the target of the same dataset row as this
 * coilset (its `desc_coilset_id` is this coilset's id).
 */
const BOUNDARY = exampleFile.boundary as BoundaryData;
const GUIDE = { spine: "#80868b", line: "#202124", plane: "#5f6368" };
const HALF = Math.PI / NFP;
const SPINE: ViewCoil = { points: boundaryCentreLine(BOUNDARY, 360), color: GUIDE.spine, radius: 0.006, closed: true };
/** The half turn's line: horizontal, in the plane φ = π/NFP, at z = 0, across the coils. */
const FLIP_LINE: ViewCoil = {
  points: [0.3, 1.55].map((R) => vec3(R * Math.cos(HALF), R * Math.sin(HALF), 0)),
  color: GUIDE.line,
  radius: 0.01,
  closed: false,
};
const FLIP_PLANE: ViewPlane = {
  corners: [
    vec3(0.3 * Math.cos(HALF), 0.3 * Math.sin(HALF), -0.55),
    vec3(1.55 * Math.cos(HALF), 1.55 * Math.sin(HALF), -0.55),
    vec3(1.55 * Math.cos(HALF), 1.55 * Math.sin(HALF), 0.55),
    vec3(0.3 * Math.cos(HALF), 0.3 * Math.sin(HALF), 0.55),
  ],
  color: GUIDE.plane,
  opacity: 0.2,
};
/**
 * One field period as a see-through cake slice: φ from phi0 to phi0 + 2π/NFP, R and Z covering every
 * coil (the period's coils reach R 0.48–1.53 m, |Z| ≤ 0.46 m, and poke about 1° past its boundaries,
 * being wavy). Side walls are outlined; the curved walls, top and bottom are built from strips.
 */
const SLICE = { rIn: 0.42, rOut: 1.6, z: 0.52, strips: 24 };
function cakeSlice(phi0: number, wall: number, fill: number): { planes: ViewPlane[]; rims: ViewCoil[] } {
  const span = (2 * Math.PI) / NFP;
  const at = (R: number, phi: number, z: number) => vec3(R * Math.cos(phi), R * Math.sin(phi), z);
  const { rIn, rOut, z } = SLICE;
  const side = (phi: number): ViewPlane => ({
    corners: [at(rIn, phi, -z), at(rOut, phi, -z), at(rOut, phi, z), at(rIn, phi, z)],
    color: GUIDE.plane,
    opacity: wall,
  });
  const planes: ViewPlane[] = [side(phi0), side(phi0 + span)];
  for (let i = 0; i < SLICE.strips; i++) {
    const a = phi0 + (span * i) / SLICE.strips, b = phi0 + (span * (i + 1)) / SLICE.strips;
    for (const R of [rIn, rOut]) planes.push({ corners: [at(R, a, -z), at(R, b, -z), at(R, b, z), at(R, a, z)], color: GUIDE.plane, opacity: fill, edge: false });
    for (const zz of [-z, z]) planes.push({ corners: [at(rIn, a, zz), at(rOut, a, zz), at(rOut, b, zz), at(rIn, b, zz)], color: GUIDE.plane, opacity: fill, edge: false });
  }
  // The four curved edges, so the slice reads as a solid piece.
  const arc = (R: number, zz: number) => Array.from({ length: SLICE.strips + 1 }, (_, i) => at(R, phi0 + (span * i) / SLICE.strips, zz));
  const rims: ViewCoil[] = [rIn, rOut].flatMap((R) => [-z, z].map((zz) => ({ points: arc(R, zz), color: GUIDE.plane, radius: 0.003, closed: false })));
  return { planes, rims };
}

/** The vertical axis the field-period copies turn about. */
const TURN_AXIS: ViewCoil = { points: [vec3(0, 0, -0.7), vec3(0, 0, 0.7)], color: GUIDE.line, radius: 0.007, closed: false };

const deg = (r: number) => (r * 180) / Math.PI;

function coilColor(c: ExpandedCoil, isCut: boolean): { color: string; radius: number } {
  // Thin tubes, as in Chapters 3–6: neighbouring coils are only about 7 cm apart, so thick tubes
  // seem to touch and cross.
  if (isCut) return { color: COLORS.selected, radius: 0.011 };
  if (c.period === 0 && !c.mirrored) return { color: COLORS.stored, radius: 0.009 };
  if (c.period === 0) return { color: COLORS.mirrored, radius: 0.008 };
  return { color: COLORS.copies, radius: 0.007 };
}

/** Toroidal angle of a coil's centre of mass, in [0, 2π). */
function coilAngle(points: readonly Vector3[]): number {
  let x = 0, y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
}

/** (R, Z) of grid node k = j·n + i over the window PLANE. */
const gridRZ = (n: number, k: number): [number, number] => [
  PLANE.rMin + ((PLANE.rMax - PLANE.rMin) * (k % n)) / (n - 1),
  PLANE.zMin + ((PLANE.zMax - PLANE.zMin) * Math.floor(k / n)) / (n - 1),
];
/** Vertices of the drawn surface per side: finer than the field grid, so the surface follows the coil smoothly. */
const SURFACE_N = 81;

/**
 * The field through the surface across the cut coil (`spanningSurface`), and the distance to each
 * coil, at the surface's own points over the PLANE grid, per coil, so any subset can be summed
 * cheaply. "Through" = B·n with the surface's unit normal n (toward increasing toroidal angle):
 * the field's toroidal part B_φ where the surface is flat.
 */
function surfaceFieldPerCoil(coils: readonly CurrentCarryingFilament[], surf: SpanningSurface) {
  const nodes = Array.from({ length: PLANE.n * PLANE.n }, (_, k) => gridRZ(PLANE.n, k));
  const pts = nodes.map(([R, Z]) => surf.point(R, Z));
  const normals = nodes.map(([R, Z]) => surf.normal(R, Z));
  const flat = packPoints(pts);
  return coils.map((f) => ({
    bphi: new Float64Array(biotSavartSum([f], pts).map((b, k) => b.x * normals[k].x + b.y * normals[k].y + b.z * normals[k].z)),
    d: distanceToFilament(filamentSegments(f.filament), flat),
  }));
}

const DRAW = expandCoilset(COILSET, DRAW_SAMPLES);
const FIELD = asFilaments(expandCoilset(COILSET, FIELD_SAMPLES));
const ANGLES = DRAW.map((c) => coilAngle(c.points));

/** The coils drawn at time t of the sweep: finished coils, plus the ones moving into place. */
function coilsAt(t: number): ExpandedCoil[] {
  const stored = DRAW.slice(0, N_UNIQUE);
  if (t <= 0) return stored;
  if (t < 1) {
    // Mirror images, turning from their stored coil into place: a half turn about the line φ = π/NFP, z = 0.
    const a = Math.PI * smooth(t);
    const flipping = DRAW.slice(N_UNIQUE, PERIOD_COILS).map((c) => ({
      ...c,
      points: DRAW[c.unique].points.map((p) => stellaratorFlip(p, NFP, a)),
    }));
    return [...stored, ...flipping];
  }
  if (t >= NFP) return DRAW;
  // Period k = floor(t) is being copied: the k blocks before it are in place, and its copy turns
  // round the vertical axis from the previous block's position into its own.
  const k = Math.floor(t);
  const placed = DRAW.slice(0, k * PERIOD_COILS);
  if (t === k) return placed;
  const u = smooth(t - k);
  const moving = DRAW.slice(k * PERIOD_COILS, (k + 1) * PERIOD_COILS).map((c) => ({
    ...c,
    points: c.points.map((p) => rotateZ(p, (-(1 - u) * 2 * Math.PI) / NFP)),
  }));
  return [...placed, ...moving];
}

/** How many coils are in place (their field is shown) at time t: 6, 12, 24, 36. */
const finishedAt = (t: number) => (t < 1 ? N_UNIQUE : PERIOD_COILS * Math.min(NFP, Math.floor(t)));

export function FourierCoil3DStep({ nav }: { nav: StepNav }) {
  /** The coloured surface spans this stored coil (0-based). */
  const [cutIndex, setCutIndex] = useState(0);
  const cut = useDeferredValue(cutIndex);
  // The sweep plays once on arrival (unless reduced motion is asked for), ending on the full set.
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [t, setT] = useState(() => (prefersReducedMotion() ? NFP : 0));

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const ms = now - t0;
      setT(timelineT(ms));
      if (ms < TIMELINE) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const showStage = (s: number) => {
    setPlaying(false);
    setT(s);
  };

  const finished = finishedAt(t);
  const drawn = useMemo(() => coilsAt(t), [t]);
  const cutCoil = DRAW[cut];
  const phi = ANGLES[cut];
  /** The cut coil, projected onto its plane: (R, Z). */
  const outline: [number, number][] = useMemo(() => cutCoil.points.map((p) => [Math.hypot(p.x, p.y), p.z]), [cutCoil]);

  /** The surface across the cut coil, bent like it (a flat cut plane would cut through the wavy coil). */
  const surf = useMemo(() => spanningSurface(cutCoil.points, phi), [cutCoil, phi]);
  const perCoil = useMemo(() => surfaceFieldPerCoil(FIELD, surf), [surf]);
  const surfaceGrid = useMemo(
    () => ({ n: SURFACE_N, positions: Array.from({ length: SURFACE_N * SURFACE_N }, (_, k) => surf.point(...gridRZ(SURFACE_N, k))) }),
    [surf],
  );
  /** The outline in the plane's unit coordinates, for cutting the 3D texture. */
  const outlineUV: [number, number][] = useMemo(
    () => outline.map(([r, z]) => [(r - PLANE.rMin) / (PLANE.rMax - PLANE.rMin), (z - PLANE.zMin) / (PLANE.zMax - PLANE.zMin)]),
    [outline],
  );
  const field = useMemo(() => {
    const bphi = new Float64Array(PLANE.n * PLANE.n);
    const d = new Float64Array(PLANE.n * PLANE.n).fill(Infinity);
    for (const c of perCoil.slice(0, finished)) {
      for (let k = 0; k < bphi.length; k++) {
        bphi[k] += c.bphi[k];
        d[k] = Math.min(d[k], c.d[k]);
      }
    }
    // Nodes on a wire (within round-off) have no finite field: paint them saturated, with the
    // sign of the field around them, so the smoothed image has no holes.
    let total = 0;
    for (const b of bphi) if (Number.isFinite(b)) total += b;
    const fill = Math.sign(total) * 1e3;
    for (let k = 0; k < bphi.length; k++) if (!Number.isFinite(bphi[k])) bphi[k] = fill;
    return { bphi, d };
  }, [perCoil, finished]);

  /** This view's colour band: 5th–99th percentile of |B_φ| inside the cut coil (see Band). */
  const band: Band = useMemo(() => {
    const vals: number[] = [];
    for (let j = 0; j < PLANE.n; j++) {
      const z = PLANE.zMin + ((PLANE.zMax - PLANE.zMin) * j) / (PLANE.n - 1);
      for (let i = 0; i < PLANE.n; i++) {
        const k = j * PLANE.n + i;
        const r = PLANE.rMin + ((PLANE.rMax - PLANE.rMin) * i) / (PLANE.n - 1);
        if (field.d[k] >= BAND_MIN_DISTANCE && Number.isFinite(field.bphi[k]) && insidePolygon(r, z, outline)) vals.push(Math.abs(field.bphi[k]));
      }
    }
    if (vals.length < 2) return { lo: 0.1, hi: 1 };
    vals.sort((x, y) => x - y);
    const lo = Math.max(0.01, percentile(vals, 0.05));
    const hi = Math.max(lo * 1.5, percentile(vals, 0.99));
    return { lo, hi };
  }, [field, outline]);
  const banded = useMemo(() => field.bphi.map((b) => bandValue(b, band)), [field, band]);

  const heatPlane: HeatPlane = useMemo(
    () => ({
      corners: [
        vec3(PLANE.rMin * Math.cos(phi), PLANE.rMin * Math.sin(phi), PLANE.zMin),
        vec3(PLANE.rMax * Math.cos(phi), PLANE.rMax * Math.sin(phi), PLANE.zMin),
        vec3(PLANE.rMax * Math.cos(phi), PLANE.rMax * Math.sin(phi), PLANE.zMax),
        vec3(PLANE.rMin * Math.cos(phi), PLANE.rMin * Math.sin(phi), PLANE.zMax),
      ],
      image: clippedHeatmap(heatmapCanvas(banded, null, PLANE.n, PLANE.n, 0, PLANE_SCALE), PLANE.n, outlineUV, TEXTURE_SIZE),
      grid: surfaceGrid,
    }),
    [banded, phi, outlineUV, surfaceGrid],
  );

  const outlines: CrossingOutline[] = useMemo(() => [{ points: outline, color: COLORS.selected, dashed: false }], [outline]);

  const stage = Math.min(NFP, Math.ceil(t)); // a stage is shown as soon as its motion starts
  /** The whole coilset is in place: the construction guides (turning axis, slices, z axis) are removed. */
  const complete = t >= NFP;
  // From stage 2: one cake slice per field period. Periods in place are faint; the one being
  // copied is darker and turns with its coils (from the previous period's place into its own).
  const slices = useMemo(() => {
    if (stage < 2 || complete) return { planes: [] as ViewPlane[], rims: [] as ViewCoil[] };
    const span = (2 * Math.PI) / NFP;
    const placed = Math.min(NFP, Math.floor(t));
    const moving = t < NFP && t > placed ? placed : -1;
    const out = { planes: [] as ViewPlane[], rims: [] as ViewCoil[] };
    for (let k = 0; k < placed; k++) {
      const s = cakeSlice(k * span, 0.07, 0.025);
      out.planes.push(...s.planes);
      out.rims.push(...s.rims);
    }
    if (moving >= 0) {
      const u = smooth(t - moving);
      const s = cakeSlice(moving * span - (1 - u) * span, 0.2, 0.08);
      out.planes.push(...s.planes);
      out.rims.push(...s.rims.map((r) => ({ ...r, color: GUIDE.line, radius: 0.005 })));
    }
    return out;
  }, [stage, t, complete]);
  const viewCoils: ViewCoil[] = useMemo(
    () => [
      ...drawn.map((c, i) => ({
        points: c.points,
        ...coilColor(c, i === cut),
        electrons: i === cut,
        currentSign: Math.sign(c.current),
      })),
      SPINE,
      ...(stage === 1 ? [FLIP_LINE] : stage >= 2 && !complete ? [TURN_AXIS, ...slices.rims] : []),
    ],
    [drawn, cut, stage, complete, slices],
  );
  const planes = useMemo(() => (stage === 1 ? [FLIP_PLANE] : slices.planes), [stage, slices]);

  const kA = (COILSET.currents.reduce((a, c) => a + Math.abs(c), 0) / N_UNIQUE / 1e3).toFixed(0);
  const nCoeffs = COILSET.coil_x_n[0].length;
  const storedCode = `
coilset.coil_x_n    # (${N_UNIQUE}, ${nCoeffs})  x coefficients of each stored coil [m]
coilset.coil_y_n    # (${N_UNIQUE}, ${nCoeffs})  y coefficients
coilset.coil_z_n    # (${N_UNIQUE}, ${nCoeffs})  z coefficients   <- new in 3D
coilset.currents    # (${N_UNIQUE},)  about ${kA} kA each [A]
coilset.n_field_periods            # ${NFP}
coilset.is_stellarator_symmetric   # True`;

  const tex = (s: string) => <Equation display={false} tex={s} />;
  const halfDeg = deg(Math.PI / NFP).toFixed(0);
  const periodDeg = deg((2 * Math.PI) / NFP).toFixed(0);
  const cutLabel = `stored coil ${cut + 1} of ${N_UNIQUE} · φ = ${deg(phi).toFixed(0)}°`;

  const stageText = [
    <>{N_UNIQUE} stored coils, over half a field period: all a coilset stores. Grey: the plasma's centre line</>,
    <>
      Stellarator symmetry: a half turn about the dark line, in the grey plane, flips each stored coil into its mirror image —{" "}
      {PERIOD_COILS} coils, one field period
    </>,
    ...STAGES.slice(2).map((k) => (
      <>
        Field periods: the slice of {PERIOD_COILS} coils (grey walls) is copied and turned {periodDeg}° about the vertical axis
        (dark), like a piece of cake — {k * PERIOD_COILS} coils, {k} field periods
      </>
    )),
  ];
  const stageLabel = (k: number) =>
    k === 0 ? `${N_UNIQUE} stored` : k === 1 ? `${PERIOD_COILS}: stellarator symmetry` : `${k * PERIOD_COILS}: ${k} field periods`;

  return (
    <div className="split">
      <div className="viz">
        <div className="viewport-wrap">
          <CoilViewport3D coils={viewCoils} heatPlane={heatPlane} planes={planes} showAxis={!complete} height={560} />
          <div className="plot-overlay viewport-overlay">
            <Segmented
              label="Sweep"
              value={String(stage)}
              options={STAGES.map((s) => ({ value: String(s), label: stageLabel(s) }))}
              onChange={(v) => showStage(Number(v))}
            />
            <button type="button" onClick={playing ? () => setPlaying(false) : () => (setT(0), setPlaying(true))}>
              {playing ? "Pause" : "▶ Play the sweep"}
            </button>
          </div>
          <p className="sweep-caption" aria-live="polite">
            <b>{stage + 1}.</b> {complete ? (
              <>
                The whole coilset: {NFP} slices of {PERIOD_COILS} coils, {TOTAL_COILS} coils in all, made from the {N_UNIQUE} stored
                ones by the two symmetries
              </>
            ) : (
              stageText[stage]
            )}
          </p>
        </div>
        <p className="hint">
          Dark green: the {N_UNIQUE} stored coils · mid green: their mirror images · light green: the copies in the other field
          periods · grey: the plasma's centre line, the middle of the target boundary's cross-sections (its spine)
        </p>
        <div className="viz-controls">
          <Segmented
            label="Field across stored coil"
            value={String(cutIndex)}
            options={COIL_OPTIONS}
            onChange={(v) => setCutIndex(Number(v))}
          />
        </div>
        <div className="cross-section-row">
          <CrossSection2D
            values={banded}
            distance={field.d}
            n={PLANE.n}
            extent={PLANE}
            maskDistance={0}
            scale={PLANE_SCALE}
            dots={[]}
            outlines={outlines}
            transparentMask
            clip={outline}
            label={`Field through the surface across ${cutLabel}, seen face on`}
          />
          <p className="hint">
            <b>The surface, seen face on: {cutLabel}.</b> It spans the selected coil (darkest, with electrons) and bends
            with it, like a soap film. Colours: the field through it, as in 3D. R is the distance from the vertical axis. Play the
            sweep and watch the field build up as the coils are added.
          </p>
        </div>
        <BandLegend band={band} />
        <p className="electron-legend muted">
          <i aria-hidden="true" /> electrons on the selected coil, drifting opposite to its current (speed not to scale)
        </p>
        <div className="readout">
          <span className="muted">field of the {finished} coils in place</span>
        </div>
        <p className="hint">Drag to rotate · scroll to zoom · coloured across the selected coil only; next to the wires the colours saturate</p>
        <details className="panel-section details">
          <summary>Simplifications</summary>
          <ul className="bullets">
            <li>
              <b>Real coils.</b> Geometry and currents are CoilStellaration data: the refined coilset <code>{PROVENANCE.id}</code>{" "}
              from <code>{PROVENANCE.dataset}</code>.
            </li>
            <li>
              <b>The animation.</b> The mirror images are shown turning into place and the copies sliding round the axis; only
              their final positions are part of the coilset, and only coils in place count in the field.
            </li>
            <li>
              <b>Field shown inside the coil only, on a log scale.</b> Next to a thin wire the field grows without bound: the
              colours saturate there. Each view spreads its own range (5th to 99th percentile inside the coil, on the legend)
              over the whole light-to-dark ramp. The field goes through toward −φ (clockwise seen from above) everywhere inside
              the coil except at a few grid points near a wire, which are drawn red.
            </li>
            <li>
              <b>The surface.</b> Any surface bounded by the coil would do (the field through all of them adds up to the same
              total, the coil's flux). This one is the plane of the coil bent toroidally so it meets the wavy coil all round:
              the coil's sideways offsets smoothly interpolated across it (mean value coordinates).
            </li>
            <li>
              <b>Sampled curves.</b> The surface's colours use {FIELD_SAMPLES} straight pieces per coil (about 1% from the
              exact field).
            </li>
            <li>
              <b>Coils only.</b> No plasma current is included; the field shown is that of the coils in place.
            </li>
          </ul>
        </details>
      </div>

      <aside className="panel">
        <header>
          <p className="eyebrow">Step 2.3</p>
          <h2>A real coilset in 3D</h2>
          <p>
            A real CoilStellaration coilset has {TOTAL_COILS} coils, but it stores only {N_UNIQUE}. Two symmetries give the
            rest: {N_UNIQUE} → {PERIOD_COILS} by stellarator symmetry, then{" "}
            {STAGES.slice(1).map((k) => k * PERIOD_COILS).join(" → ")} by the {NFP} field periods.
            Same law as before. The field is shown on a surface stretched across one coil, like a soap film, in blue, the colour
            of the magnetic field: here the field goes through it the same way everywhere, so only its strength is shown.
          </p>
          <OperatorFlow
            inputs={[
              {
                kind: "coil",
                title: "Coil geometry",
                detail: (
                  <>
                    x, y, z coefficients of {N_UNIQUE} stored coils [m], ×{2 * NFP} by symmetry = {TOTAL_COILS} coils
                  </>
                ),
                changed: true,
              },
              { kind: "current", title: "Currents", detail: "one per stored coil [A]", value: `about ${kA} kA each` },
            ]}
            operator="Biot–Savart"
            operatorDetail="same law, summed over the coils"
            output={{ kind: "field", title: "Magnetic field B", detail: "everywhere in space [T]" }}
          />
        </header>

        <Section title="Two symmetries">
          <ul className="bullets">
            <li>
              <b>Stellarator symmetry: a half turn.</b> Turn a coil half a turn about the dark line that lies flat in the grey
              plane at φ = {halfDeg}° (a mirror in that plane, then upside down). Half a field period becomes a whole one.
            </li>
            <li>
              <b>Field periods: a turn about the vertical axis.</b> One period is a slice of the torus, like a piece of cake
              (grey walls). Copy the slice and turn it by {periodDeg}° about the vertical axis through the middle of the torus:
              {NFP} slices make the whole torus.
            </li>
            <li>
              The grey centre line shows both: the half turn maps it onto itself (it crosses the dark line), and so does a
              turn by {periodDeg}°.
            </li>
          </ul>
        </Section>

        <Section title="The sweep, step by step">
          <ol className="bullets steps sweep-steps">
            <li className={stage === 0 ? "active" : ""}>
              <b>{N_UNIQUE} stored coils.</b> They cover half a field period, from φ = 0° to {halfDeg}°. These {N_UNIQUE} are all
              a coilset stores.
            </li>
            <li className={stage === 1 ? "active" : ""}>
              <b>Stellarator symmetry ({N_UNIQUE} → {PERIOD_COILS}).</b> Flip each stored coil: half a turn about the dark line in
              the grey plane at φ = {halfDeg}°, with its current reversed. The {N_UNIQUE} flipped coils and the {N_UNIQUE} stored
              ones together make one field period.
            </li>
            {STAGES.slice(2).map((k) => (
              <li key={k} className={stage === k ? "active" : ""}>
                <b>
                  Field period {k} ({(k - 1) * PERIOD_COILS} → {k * PERIOD_COILS}).
                </b>{" "}
                Copy the {PERIOD_COILS} coils of one period once more, turned {periodDeg}° further about the vertical axis: {k * PERIOD_COILS}{" "}
                coils, {k} field periods{k === NFP ? ", the whole coilset" : ""}.
              </li>
            ))}
          </ol>
          <CodeBlock code={storedCode} label="What a CoilStellaration coilset stores" />
        </Section>

        <Section title="The description">
          <Equation tex={String.raw`\begin{pmatrix}x(s)\\y(s)\\z(s)\end{pmatrix}=\begin{pmatrix}x_0\\y_0\\z_0\end{pmatrix}+\sum_{n=1}^{N}\left[\begin{pmatrix}x_{cn}\\y_{cn}\\z_{cn}\end{pmatrix}\cos ns+\begin{pmatrix}x_{sn}\\y_{sn}\\z_{sn}\end{pmatrix}\sin ns\right]`} />
          <ul className="bullets">
            <li>Exactly the series of 2.2, with {tex("z(s)")} added: a constant, then a cos and a sin weight per n.</li>
            <li>
              This coilset uses Fourier modes up to N = {N_FULL}. This means {nCoeffs} numbers per dimension (x, y, z), so a
              coil is described by exactly {3 * nCoeffs} numbers. As we have {N_UNIQUE} independent coils, the number of
              degrees of freedom (DOF) is {N_UNIQUE * 3 * nCoeffs}! (Plus one current per coil.)
            </li>
          </ul>
        </Section>

        <Remember>A coilset stores only its distinct coils, as Fourier coefficients and currents; symmetry generates the rest.</Remember>

        <NextStepButton {...nav} />
      </aside>
    </div>
  );
}
