export interface StepInfo {
  id: string;
  number: string;
  title: string;
  /** Unavailable steps are shown but cannot be opened. */
  available: boolean;
  note?: string;
}

interface StepNavigatorProps {
  steps: StepInfo[];
  /** Accessible name of the navigation, e.g. "Chapter 3 steps". */
  label?: string;
  activeId: string;
  onSelect: (id: string) => void;
}

export function StepNavigator({ steps, activeId, onSelect, label = "Biot–Savart explorer steps" }: StepNavigatorProps) {
  const idx = steps.findIndex((s) => s.id === activeId);
  const prev = steps.slice(0, idx).reverse().find((s) => s.available);
  const next = steps.slice(idx + 1).find((s) => s.available);
  return (
    <nav className="step-nav" aria-label={label}>
      <button type="button" className="step-arrow" disabled={!prev} onClick={() => prev && onSelect(prev.id)} aria-label="Previous step">
        ←
      </button>
      <ol>
        {steps.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className={`step${s.id === activeId ? " active" : ""}`}
              disabled={!s.available}
              aria-current={s.id === activeId ? "step" : undefined}
              title={s.available ? s.title : `${s.title} — ${s.note ?? "not yet available"}`}
              onClick={() => onSelect(s.id)}
            >
              <span className="step-number">{s.number}</span>
              <span className="step-title">{s.title}</span>
              {!s.available && s.note && <span className="step-note">{s.note}</span>}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="step-arrow" disabled={!next} onClick={() => next && onSelect(next.id)} aria-label="Next step">
        →
      </button>
    </nav>
  );
}
