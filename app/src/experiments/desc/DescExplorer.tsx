/** Chapter 6: DESC. Three steps; the active one is mirrored in the URL hash. */

import { useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { ProblemStep } from "./ProblemStep";
import { ResultStep } from "./ResultStep";
import { RunStep } from "./RunStep";

export const CHAPTER6_STEPS: StepInfo[] = [
  { id: "c6-problem", number: "6.1", title: "The optimization problem", available: true },
  { id: "c6-run", number: "6.2", title: "The run, step by step", available: true },
  { id: "c6-result", number: "6.3", title: "Where it ends", available: true },
];

export function DescExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const [active, setActiveState] = useState(() => {
    const id = window.location.hash.slice(1);
    return CHAPTER6_STEPS.some((s) => s.id === id) ? id : CHAPTER6_STEPS[0].id;
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  const idx = CHAPTER6_STEPS.findIndex((s) => s.id === active);
  const next = CHAPTER6_STEPS[idx + 1];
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
      <StepNavigator steps={CHAPTER6_STEPS} activeId={active} onSelect={setActive} label="Chapter 6 steps" />
      {active === "c6-problem" && <ProblemStep nav={nav} />}
      {active === "c6-run" && <RunStep nav={nav} />}
      {active === "c6-result" && <ResultStep nav={nav} />}
    </>
  );
}
