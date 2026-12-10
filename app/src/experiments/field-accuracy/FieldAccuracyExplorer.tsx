/** Chapter 3: the inverse problem, then magnetic field accuracy. Four steps (3.0–3.3); the active one is mirrored in the URL hash. */

import { useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { FindCoilStep } from "./FindCoilStep";
import { InverseProblemStep } from "./InverseProblemStep";
import { NormalFieldStep } from "./NormalFieldStep";
import { SurfaceNormalStep } from "./SurfaceNormalStep";

export const CHAPTER3_STEPS: StepInfo[] = [
  { id: "c3-inverse", number: "3.0", title: "The inverse problem", available: true },
  { id: "c3-find-coil", number: "3.1", title: "A target field", available: true },
  { id: "c3-surface", number: "3.2", title: "Boundary and normal", available: true },
  { id: "c3-normal-field", number: "3.3", title: "B·n: two coilsets compared", available: true },
];

export function FieldAccuracyExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const [active, setActiveState] = useState(() => {
    const id = window.location.hash.slice(1);
    return CHAPTER3_STEPS.some((s) => s.id === id) ? id : CHAPTER3_STEPS[0].id;
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  const idx = CHAPTER3_STEPS.findIndex((s) => s.id === active);
  const next = CHAPTER3_STEPS[idx + 1];
  const nav: StepNav = {
    next,
    nextChapter,
    onNext: () => {
      if (!next) return;
      setActive(next.id);
      window.scrollTo({ top: 0 });
    },
  };
  return (
    <>
      <StepNavigator steps={CHAPTER3_STEPS} activeId={active} onSelect={setActive} label="Chapter 3 steps" />
      {active === "c3-inverse" && <InverseProblemStep nav={nav} />}
      {active === "c3-find-coil" && <FindCoilStep nav={nav} />}
      {active === "c3-surface" && <SurfaceNormalStep nav={nav} />}
      {active === "c3-normal-field" && <NormalFieldStep nav={nav} />}
    </>
  );
}
