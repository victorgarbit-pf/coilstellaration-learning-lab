/**
 * Read-only table of a coil's Fourier coefficients in DESC layout: one row per term, in the
 * stored order [sin N … sin 1, const, cos 1 … cos N], one column per coordinate.
 * Used by Step 2.2 (X_n, Y_n) and Step 2.3 (X_n, Y_n, Z_n) so the two look the same.
 */

import { ReactNode } from "react";

export function termLabel(i: number, N: number): string {
  const n = i - N;
  if (n === 0) return "const";
  const k = Math.abs(n) === 1 ? "s" : `${Math.abs(n)}s`;
  return n < 0 ? `sin ${k}` : `cos ${k}`;
}

export function CoefficientTable({ columns, caption }: {
  columns: { label: ReactNode; values: readonly number[] }[];
  caption?: ReactNode;
}) {
  const rows = columns[0]?.values.length ?? 0;
  const N = (rows - 1) / 2;
  return (
    <table className="coeff-table numeric">
      {caption && <caption>{caption}</caption>}
      <thead>
        <tr>
          <th scope="col">term</th>
          {columns.map((c, j) => (
            <th scope="col" key={j}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, i) => (
          <tr key={i}>
            <th scope="row">{termLabel(i, N)}</th>
            {columns.map((c, j) => (
              <td key={j}>{c.values[i].toFixed(4)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
