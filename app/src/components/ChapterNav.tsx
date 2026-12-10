/** The chapters of the Learning Lab, as compact tabs above the steps. Unbuilt chapters are shown, disabled. */

export interface ChapterInfo {
  number: number;
  title: string;
  available: boolean;
  /** Page heading: [highlighted part, rest]. */
  heading?: [string, string];
  /** Step id opened when the chapter is chosen. */
  firstStep?: string;
}

export function ChapterNav({ chapters, active, onSelect }: { chapters: ChapterInfo[]; active: number; onSelect: (n: number) => void }) {
  return (
    <nav className="chapter-nav" aria-label="Chapters">
      <ol>
        {chapters.map((c) => (
          <li key={c.number}>
            <button
              type="button"
              className={c.number === active ? "active" : ""}
              aria-current={c.number === active ? "page" : undefined}
              disabled={!c.available}
              title={c.number === 0 ? c.title : c.available ? `Chapter ${c.number}: ${c.title}` : `Chapter ${c.number}: ${c.title} — not built yet`}
              onClick={() => onSelect(c.number)}
            >
              {c.number > 0 && <span className="chapter-number">{c.number}</span>} {c.title}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
