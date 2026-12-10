/**
 * Electrons drifting along a wire, drawn in SVG pixel coordinates.
 *
 * Physics shown: in a metal wire the charge carriers are electrons, and they drift
 * *opposite* to the conventional current I. Speed is proportional to |I| but not to scale
 * (real drift speeds are fractions of a millimetre per second). At I = 0 they stand still.
 *
 * Drawing: one dashed path along the wire (short yellow streaks) over a wider, faint copy (a
 * glow). Motion only moves the dash offset, set directly on the two elements each frame, so
 * nothing is recomputed or re-rendered per frame. On a closed wire the spacing is adjusted so a
 * whole number of streaks fits, with no seam where the path closes.
 */

import { useEffect, useMemo, useRef } from "react";
import { prefersReducedMotion } from "./motion";

/** Default drift speed on screen at |flow| = 1 [px/s]. Kept slow on purpose. */
export const ELECTRON_SPEED = 36;
const SPACING = 20; // px between electrons
const STREAK = 5; // px, length of each streak (plus its round caps)

export function ElectronFlow({ points, closed, flow, speed = ELECTRON_SPEED }: {
  /** Wire vertices in pixels, in the order that defines the current's positive direction. */
  points: [number, number][];
  closed: boolean;
  /** Current as a fraction of the slider's maximum, signed: + flows from the first vertex to the last. */
  flow: number;
  /** Drift speed at |flow| = 1 [px/s]. */
  speed?: number;
}) {
  const glow = useRef<SVGPathElement>(null);
  const core = useRef<SVGPathElement>(null);
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const { d, dash } = useMemo(() => {
    let length = 0;
    for (let i = 1; i < points.length + (closed ? 1 : 0); i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i % points.length];
      length += Math.hypot(bx - ax, by - ay);
    }
    const spacing = closed && length > 0 ? length / Math.max(1, Math.round(length / SPACING)) : SPACING;
    const path = points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join("") + (closed ? "Z" : "");
    return { d: path, dash: `${STREAK} ${(spacing - STREAK).toFixed(3)}` };
  }, [points, closed]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    let offset = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // A growing offset moves the streaks toward the first vertex: against the current.
      offset = (offset + speedRef.current * flowRef.current * dt) % 1e6;
      const v = offset.toFixed(2);
      glow.current?.setAttribute("stroke-dashoffset", v);
      core.current?.setAttribute("stroke-dashoffset", v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (points.length < 2) return null;
  return (
    <g className="electrons" pointerEvents="none" aria-hidden="true">
      <path ref={glow} className="glow" d={d} strokeDasharray={dash} />
      <path ref={core} className="core" d={d} strokeDasharray={dash} />
    </g>
  );
}
