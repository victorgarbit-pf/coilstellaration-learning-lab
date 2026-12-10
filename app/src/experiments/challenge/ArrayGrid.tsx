/**
 * A 2D array drawn as a grid of cells, each shaded by log10|value| (four decades, relative to
 * the array's largest entry). Exact zeros are left blank. Hover a cell for its value.
 */

export function ArrayGrid({ name, values, rows, cols, tone, cell = 13 }: {
  name: string;
  values: number[][];
  /** Axis captions. */
  rows: string;
  cols: string;
  /** "target": near-black (a shape to reproduce); "coil": green. */
  tone: "target" | "coil";
  cell?: number;
}) {
  const nR = values.length, nC = values[0].length;
  const max = Math.max(...values.flat().map(Math.abs));
  const [r, g, b] = tone === "target" ? [32, 33, 36] : [26, 115, 52];
  const W = nC * cell, H = nR * cell;
  return (
    <figure className="array-grid">
      <figcaption>
        <code>{name}</code> <span className="shape">[{nR} × {nC}]</span>
      </figcaption>
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} width={W + 2} height={H + 2} role="img" aria-label={`${name}: ${nR} by ${nC} numbers`}>
        {values.map((row, i) =>
          row.map((v, j) => {
            const a = v === 0 ? 0 : Math.max(0.06, 1 + Math.log10(Math.abs(v) / max) / 4);
            return (
              <rect key={`${i}-${j}`} x={j * cell} y={i * cell} width={cell - 1} height={cell - 1} fill={`rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`} className="cell">
                <title>{`${name}[${i}][${j}] = ${v.toPrecision(4)}`}</title>
              </rect>
            );
          }),
        )}
      </svg>
      <p className="axes">
        rows: {rows}; columns: {cols}
      </p>
    </figure>
  );
}
