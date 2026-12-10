/**
 * A link to a step in another chapter, by its id (e.g. "c6-run"). The app follows the hash
 * (App.tsx listens to hashchange), and the target chapter's explorer opens that step when it
 * mounts. Meant for cross-chapter links only: within one chapter, use its step navigator.
 */

import { ReactNode } from "react";

export function StepLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="step-link" href={`#${to}`}>
      {children}
    </a>
  );
}
