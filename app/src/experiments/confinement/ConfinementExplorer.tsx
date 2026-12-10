/** Chapter 1: tokamak vs stellarator, on a single page. */

import { StepNav } from "../../components/NextStepButton";
import { TwoWaysPage } from "./TwoWaysPage";

export function ConfinementExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  return <TwoWaysPage nav={{ nextChapter, onNext: () => {} }} />;
}
