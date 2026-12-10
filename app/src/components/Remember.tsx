import { ReactNode } from "react";

/** The one thing to take away from a step: a single sentence, no list. */
export function Remember({ children }: { children: ReactNode }) {
  return (
    <section className="remember" aria-labelledby="remember-title">
      <h3 id="remember-title">What to remember</h3>
      <p>{children}</p>
    </section>
  );
}
