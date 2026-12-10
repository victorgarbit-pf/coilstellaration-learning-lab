/** Chapter 4: engineering constraints. Three steps; the active one is mirrored in the URL hash. */

import { useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { CurvatureStep } from "./CurvatureStep";
import { DistanceStep } from "./DistanceStep";
import { TradeoffStep } from "./TradeoffStep";

export const CHAPTER4_STEPS: StepInfo[] = [
  { id: "c4-curvature", number: "4.1", title: "Curvature", available: true },
  { id: "c4-distances", number: "4.2", title: "Distances", available: true },
  { id: "c4-tradeoff", number: "4.3", title: "Trade-off and targets", available: true },
];

export function ConstraintsExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const [active, setActiveState] = useState(() => {
    const id = window.location.hash.slice(1);
    return CHAPTER4_STEPS.some((s) => s.id === id) ? id : CHAPTER4_STEPS[0].id;
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  const idx = CHAPTER4_STEPS.findIndex((s) => s.id === active);
  const next = CHAPTER4_STEPS[idx + 1];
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
      <StepNavigator steps={CHAPTER4_STEPS} activeId={active} onSelect={setActive} label="Chapter 4 steps" />
      {active === "c4-curvature" && <CurvatureStep nav={nav} />}
      {active === "c4-distances" && <DistanceStep nav={nav} />}
      {active === "c4-tradeoff" && <TradeoffStep nav={nav} />}
    </>
  );
}
