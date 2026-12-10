/** Human-readable SI formatting with an automatically chosen prefix. */
export function formatSI(value: number, unit: string, digits = 3): string {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return `0 ${unit}`;
  const prefixes: [number, string][] = [
    [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"],
  ];
  const a = Math.abs(value);
  const [f, p] = prefixes.find(([f]) => a >= f) ?? prefixes[prefixes.length - 1];
  return `${(value / f).toPrecision(digits)} ${p}${unit}`;
}

/** Exact powers of ten with an SI prefix, e.g. 1e-4 T → "100 µT" (for log-axis labels). */
export function formatPow10SI(value: number, unit: string): string {
  const prefixes: [number, string][] = [[1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  const [f, p] = prefixes.find(([f]) => value >= f * 0.999) ?? prefixes[prefixes.length - 1];
  return `${Math.round(value / f)} ${p}${unit}`;
}

/** Compact number for axis/legend ticks: up to 3 significant digits, no trailing zeros. */
export function formatTick(v: number): string {
  if (v === 0) return "0";
  return String(Number(v.toPrecision(3)));
}
