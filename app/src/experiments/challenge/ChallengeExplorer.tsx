/** Chapter 7: the ML challenge. Four steps; the active one is mirrored in the URL hash. */

import { useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { ApproachesStep } from "./ApproachesStep";
import { DataStep } from "./DataStep";
import { ScoringStep } from "./ScoringStep";
import { TaskStep } from "./TaskStep";

export const CHAPTER7_STEPS: StepInfo[] = [
  { id: "c7-task", number: "7.1", title: "The task", available: true },
  { id: "c7-scoring", number: "7.2", title: "Scoring", available: true },
  { id: "c7-data", number: "7.3", title: "Data and tracks", available: true },
  { id: "c7-approaches", number: "7.4", title: "Approaches", available: true },
];

export function ChallengeExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const [active, setActiveState] = useState(() => {
    const id = window.location.hash.slice(1);
    return CHAPTER7_STEPS.some((s) => s.id === id) ? id : CHAPTER7_STEPS[0].id;
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  const idx = CHAPTER7_STEPS.findIndex((s) => s.id === active);
  const next = CHAPTER7_STEPS[idx + 1];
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
      <StepNavigator steps={CHAPTER7_STEPS} activeId={active} onSelect={setActive} label="Chapter 7 steps" />
      {active === "c7-task" && <TaskStep nav={nav} />}
      {active === "c7-scoring" && <ScoringStep nav={nav} />}
      {active === "c7-data" && <DataStep nav={nav} />}
      {active === "c7-approaches" && <ApproachesStep nav={nav} />}
    </>
  );
}
