import { Suspense, lazy, useState } from "react";
import { StepNav } from "../../components/NextStepButton";
import { StepInfo, StepNavigator } from "../../components/StepNavigator";
import { FourierCoilStep } from "./FourierCoilStep";
import { IntroStep } from "./IntroStep";
import { START_COIL, SharedCoil } from "./sharedCoil";
import { OpenWireStep } from "./OpenWireStep";

// Step 2.3 pulls in Three.js; load it only when opened.
const FourierCoil3DStep = lazy(() => import("./FourierCoil3DStep").then((m) => ({ default: m.FourierCoil3DStep })));

/** The explorer: an introduction, then three interactive stages. Ids are kept stable when steps are renumbered. */
const STEPS: StepInfo[] = [
  { id: "intro", number: "2.0", title: "Examples", available: true },
  { id: "open-wire", number: "2.1", title: "From a wire to a coil", available: true },
  { id: "fourier-2d", number: "2.2", title: "Fourier description", available: true },
  { id: "fourier-3d", number: "2.3", title: "Coilset in 3D", available: true },
];
/** The former Step 2.2 ("closed-coil") is now the second half of 2.1: its link opens 2.1 with the wire already closed. */
const MERGED_ID = "closed-coil";

export function BiotSavartExplorer({ nextChapter }: { nextChapter?: StepNav["nextChapter"] }) {
  const hash = window.location.hash.slice(1);
  // The active step is mirrored in the URL hash (e.g. #fourier-2d) so steps can be linked to.
  const [active, setActiveState] = useState(() => {
    if (hash === MERGED_ID) {
      window.history.replaceState(null, "", "#open-wire");
      return "open-wire";
    }
    return STEPS.some((s) => s.id === hash && s.available) ? hash : "intro";
  });
  const setActive = (id: string) => {
    setActiveState(id);
    window.history.replaceState(null, "", `#${id}`);
  };
  // The learner's coil, kept across steps: null until the wire of 2.1 is closed. 2.2 converts it to
  // Fourier coefficients (the starting circle if it is still null).
  const [coil, setCoil] = useState<SharedCoil | null>(() => (hash === MERGED_ID ? START_COIL : null));
  const idx = STEPS.findIndex((s) => s.id === active);
  const next = STEPS[idx + 1];
  const nav: StepNav = {
    next,
    nextChapter,
    onNext: () => {
      if (!next?.available) return;
      setActive(next.id);
      window.scrollTo({ top: 0 });
    },
  };
  return (
    <>
      <StepNavigator steps={STEPS} activeId={active} onSelect={setActive} />
      {active === "intro" && <IntroStep nav={nav} />}
      {active === "open-wire" && <OpenWireStep nav={nav} shared={coil} onShare={setCoil} />}
      {active === "fourier-2d" && <FourierCoilStep nav={nav} shared={coil ?? START_COIL} onShare={setCoil} />}
      {active === "fourier-3d" && (
        <Suspense fallback={<p className="hint">Loading the 3D view…</p>}>
          <FourierCoil3DStep nav={nav} />
        </Suspense>
      )}
    </>
  );
}
