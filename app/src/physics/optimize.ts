/**
 * The small optimizer shown to learners: gradient descent with a finite-difference
 * gradient and a normalised step that grows after a success and halves after a
 * failure (so the loss never increases). Deliberately simple and dependency-free.
 */

export interface DescentOptions {
  /** First step length, in the units of x. */
  initialStep: number;
  /** Largest step length. */
  maxStep: number;
  /** Finite-difference increment. */
  h?: number;
}

export function createDescent(x0: readonly number[], objective: (x: number[]) => number, o: DescentOptions) {
  let x = [...x0];
  let fx = objective(x);
  let step = o.initialStep;
  const h = o.h ?? 1e-5;
  return {
    get x() {
      return x;
    },
    get loss() {
      return fx;
    },
    /** Run up to `iterations` steps. Returns the loss after each one. */
    step(iterations: number): { losses: number[]; converged: boolean } {
      const losses: number[] = [];
      for (let it = 0; it < iterations && step > 1e-7; it++) {
        const g = x.map((_, i) => {
          const y = [...x];
          y[i] += h;
          return (objective(y) - fx) / h;
        });
        const gn = Math.hypot(...g) || 1;
        const y = x.map((v, i) => v - (step * g[i]) / gn);
        const fy = objective(y);
        if (fy < fx) {
          x = y;
          fx = fy;
          step = Math.min(step * 1.2, o.maxStep);
        } else step *= 0.5;
        losses.push(fx);
      }
      return { losses, converged: step <= 1e-7 };
    },
  };
}
