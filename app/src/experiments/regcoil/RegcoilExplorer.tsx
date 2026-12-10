/** Chapter 5: REGCOIL, the first guess. Two steps; the active one is mirrored in the URL hash. Old step ids (c5-surface, c5-potential, c5-lambda) open 5.1; c5-pros-cons (the former 5.3, now part of 5.2) opens 5.2. */

import { useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { CoilsStep } from "./CoilsStep";
import { WindingSurfaceStep } from "./WindingSurfaceStep";

export const CHAPTER5_STEPS: StepInfo[] = [
  { id: "c5-what", number: "5.1", title: "What REGCOIL does", available: true },
  { id: "c5-coils", number: "5.2", title: "From sheet to coils", available: true },
];

export function RegcoilExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const [active, setActiveState] = useState(() => {
    const hash = window.location.hash.slice(1);
    const id = hash === "c5-pros-cons" ? "c5-coils" : hash;
    return CHAPTER5_STEPS.some((s) => s.id === id) ? id : CHAPTER5_STEPS[0].id;
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  const idx = CHAPTER5_STEPS.findIndex((s) => s.id === active);
  const next = CHAPTER5_STEPS[idx + 1];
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
      <StepNavigator steps={CHAPTER5_STEPS} activeId={active} onSelect={setActive} label="Chapter 5 steps" />
      {active === "c5-what" && <WindingSurfaceStep nav={nav} />}
      {active === "c5-coils" && <CoilsStep nav={nav} />}
    </>
  );
}
