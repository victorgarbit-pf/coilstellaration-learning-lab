import { Suspense, lazy, useEffect, useState } from "react";
import { ChapterInfo, ChapterNav } from "./components/ChapterNav";
import { BiotSavartExplorer } from "./experiments/biot-savart/BiotSavartExplorer";

// Chapter 3 is all 3D (Three.js): load it only when opened.
const FieldAccuracyExplorer = lazy(() => import("./experiments/field-accuracy/FieldAccuracyExplorer").then((m) => ({ default: m.FieldAccuracyExplorer })));
const WelcomePage = lazy(() => import("./experiments/welcome/WelcomePage").then((m) => ({ default: m.WelcomePage })));
const ConfinementExplorer = lazy(() => import("./experiments/confinement/ConfinementExplorer").then((m) => ({ default: m.ConfinementExplorer })));
const RegcoilExplorer = lazy(() => import("./experiments/regcoil/RegcoilExplorer").then((m) => ({ default: m.RegcoilExplorer })));
const DescExplorer = lazy(() => import("./experiments/desc/DescExplorer").then((m) => ({ default: m.DescExplorer })));
const ChallengeExplorer = lazy(() => import("./experiments/challenge/ChallengeExplorer").then((m) => ({ default: m.ChallengeExplorer })));
const ConstraintsExplorer = lazy(() => import("./experiments/constraints/ConstraintsExplorer").then((m) => ({ default: m.ConstraintsExplorer })));

const CHAPTERS: ChapterInfo[] = [
  { number: 0, title: "Start here", available: true, heading: ["Start here:", "CoilStellaration basics for ML people"], firstStep: "c0-welcome" },
  { number: 1, title: "Tokamak vs stellarator", available: true, heading: ["Magnetic confinement:", "tokamak vs stellarator"], firstStep: "c1-two-ways" },
  { number: 2, title: "Coils make fields", available: true, heading: ["Coils make fields:", "Biot–Savart, from a wire to a coilset"], firstStep: "intro" },
  { number: 3, title: "Inverse problem", available: true, heading: ["The inverse problem:", "from a target to the coils"], firstStep: "c3-inverse" },
  { number: 4, title: "Engineering constraints", available: true, heading: ["Engineering constraints:", "coils that can be built"], firstStep: "c4-curvature" },
  { number: 5, title: "REGCOIL", available: true, heading: ["REGCOIL:", "a first guess from a current sheet"], firstStep: "c5-what" },
  { number: 6, title: "DESC", available: true, heading: ["DESC:", "refining the first guess"], firstStep: "c6-problem" },
  { number: 7, title: "The ML challenge", available: true, heading: ["The ML challenge:", "from boundary to coils"], firstStep: "c7-task" },
];

/** Step ids start with "c<chapter>-", except Chapter 2's; no hash opens the welcome page (chapter 0). */
const chapterOfHash = () => {
  const h = window.location.hash;
  if (h.length <= 1) return 0;
  const m = /^#c(\d)-/.exec(h);
  return m ? Number(m[1]) : 2;
};

export function App() {
  const [chapter, setChapter] = useState(chapterOfHash);
  const info = CHAPTERS.find((c) => c.number === chapter)!;
  // Follow links to a step in another chapter (components/StepLink) and the browser's back button.
  useEffect(() => {
    const onHash = () => {
      setChapter(chapterOfHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const open = (n: number) => {
    const c = CHAPTERS.find((x) => x.number === n);
    if (!c?.available || !c.firstStep) return;
    window.history.replaceState(null, "", `#${c.firstStep}`);
    setChapter(n);
    window.scrollTo({ top: 0 });
  };
  const nextOf = (n: number) => {
    const c = CHAPTERS.find((x) => x.number === n + 1);
    return c?.available ? { title: `${c.number} ${c.title}`, onGo: () => open(c.number) } : undefined;
  };
  return (
    <div className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">CoilStellaration Learning Lab{chapter > 0 && ` · Chapter ${chapter}`}</p>
          <h1>
            {info.heading?.[0]} <span>{info.heading?.[1]}</span>
          </h1>
        </div>
        <a href="https://github.com/proximafusion/coilstellaration" target="_blank" rel="noreferrer">
          CoilStellaration on GitHub ↗
        </a>
      </header>
      <ChapterNav chapters={CHAPTERS} active={chapter} onSelect={open} />
      <main>
        {chapter === 0 && (
          <Suspense fallback={<p className="hint">Loading…</p>}>
            <WelcomePage nav={{ nextChapter: nextOf(0), onNext: () => {} }} />
          </Suspense>
        )}
        {chapter === 1 && (
          <Suspense fallback={<p className="hint">Loading Chapter 1…</p>}>
            <ConfinementExplorer key="ch1" nextChapter={nextOf(1)} />
          </Suspense>
        )}
        {chapter === 2 && <BiotSavartExplorer key="ch2" nextChapter={nextOf(2)} />}
        {chapter === 3 && (
          <Suspense fallback={<p className="hint">Loading Chapter 3…</p>}>
            <FieldAccuracyExplorer key="ch3" nextChapter={nextOf(3)} />
          </Suspense>
        )}
        {chapter === 4 && (
          <Suspense fallback={<p className="hint">Loading Chapter 4…</p>}>
            <ConstraintsExplorer key="ch4" nextChapter={nextOf(4)} />
          </Suspense>
        )}
        {chapter === 5 && (
          <Suspense fallback={<p className="hint">Loading Chapter 5…</p>}>
            <RegcoilExplorer key="ch5" nextChapter={nextOf(5)} />
          </Suspense>
        )}
        {chapter === 6 && (
          <Suspense fallback={<p className="hint">Loading Chapter 6…</p>}>
            <DescExplorer key="ch6" nextChapter={nextOf(6)} />
          </Suspense>
        )}
        {chapter === 7 && (
          <Suspense fallback={<p className="hint">Loading Chapter 7…</p>}>
            <ChallengeExplorer key="ch7" nextChapter={nextOf(7)} />
          </Suspense>
        )}
      </main>
    </div>
  );
}
