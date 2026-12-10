import { useEffect, useRef, useState } from "react";
import { easeArrayStep, prefersReducedMotion } from "./motion";

/**
 * A displayed copy of `target` that eases toward it with time constant `tau` [s] whenever
 * `target` changes (a new array), and stops once it has arrived. With reduced motion, or
 * when the length changes, it shows the target immediately.
 *
 * Used to let the drawn field lag behind its source. It is a visual effect: in between,
 * the shown array is a blend of the old and new targets.
 */
export function useEasedArray(target: Float64Array, tau: number, tol: number): Float64Array {
  const shownRef = useRef<Float64Array>(Float64Array.from(target));
  const [, setFrame] = useState(0);

  useEffect(() => {
    const shown = shownRef.current;
    if (tau <= 0 || prefersReducedMotion() || shown.length !== target.length) {
      shownRef.current = Float64Array.from(target);
      setFrame((f) => f + 1);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // A fresh array each frame, so consumers that memoise on identity redraw.
      const next = Float64Array.from(shownRef.current);
      const arrived = easeArrayStep(next, target, dt, tau, tol);
      shownRef.current = next;
      setFrame((f) => f + 1);
      if (!arrived) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, tau, tol]);

  return shownRef.current;
}
