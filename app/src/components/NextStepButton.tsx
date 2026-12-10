import { StepInfo } from "./StepNavigator";

export interface StepNav {
  /** The step after this one, if any. */
  next?: StepInfo;
  onNext: () => void;
  /** On a chapter's last step: the next chapter, if it is built. */
  nextChapter?: { title: string; onGo: () => void };
  /** Set while the learner must do something on this step first: the button is disabled and shows this reason. */
  blockedReason?: string;
}

/** "Next" call to action placed after a step's "What to remember". Disabled while the next step is not built yet. */
export function NextStepButton({ next, onNext, nextChapter, blockedReason }: StepNav) {
  if (!next) {
    if (!nextChapter) return null;
    return (
      <div className="next-step">
        <button type="button" className="primary" onClick={nextChapter.onGo}>
          Next chapter: {nextChapter.title} →
        </button>
      </div>
    );
  }
  return (
    <div className="next-step">
      <button type="button" className="primary" disabled={!next.available || !!blockedReason} onClick={onNext}>
        Next: {next.number} {next.title} →
      </button>
      {blockedReason && <span className="muted">{blockedReason}</span>}
      {!blockedReason && !next.available && next.note && <span className="muted">Coming in {next.note}</span>}
    </div>
  );
}
