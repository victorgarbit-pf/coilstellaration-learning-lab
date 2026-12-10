import { ColorScale, MASK_COLOR, denormalize, divergingColor, normalize } from "./colormap";
import { formatTick } from "./format";

interface ColorLegendProps {
  scale: ColorScale;
  /** Factor converting data units to display units, e.g. 1e3 for T → mT. */
  displayFactor: number;
  label: string;
  /** Legend entry for masked cells; omitted when undefined. */
  maskLabel?: string;
  /** Values [data units] marked on the bar, e.g. contour levels (drawn at ±value). */
  marks?: number[];
}

/** Symmetric-log ticks: 0 and ±each decade from vMax down, while above the linear threshold (at most 3 a side). */
function symlogTicks(scale: ColorScale): number[] {
  const pos: number[] = [];
  for (let v = scale.vMax; pos.length < 3 && v >= 3 * (scale.linThreshold ?? 0); v /= 10) pos.push(v);
  return [...pos.map((v) => -v), 0, ...pos.reverse()];
}

export function ColorLegend({ scale, displayFactor, label, maskLabel, marks = [] }: ColorLegendProps) {
  const W = 300, H = 12, pad = 22;
  const stops = Array.from({ length: 65 }, (_, k) => -1 + (2 * k) / 64);
  const tickValues =
    scale.mode === "linear"
      ? [-1, -0.5, 0, 0.5, 1].map((t) => denormalize(t, scale))
      : symlogTicks(scale);
  const x = (t: number) => pad + ((t + 1) / 2) * W;
  const gradId = `legend-grad-${scale.mode}`;
  return (
    <figure className="legend">
      <svg width={W + 2 * pad} height={H + 30} viewBox={`0 0 ${W + 2 * pad} ${H + 30}`}>
        <defs>
          <linearGradient id={gradId}>
            {stops.map((t) => (
              <stop key={t} offset={(t + 1) / 2} stopColor={`rgb(${divergingColor(t).join(",")})`} />
            ))}
          </linearGradient>
        </defs>
        <rect x={pad} y={2} width={W} height={H} fill={`url(#${gradId})`} stroke="var(--grey-400)" strokeWidth={0.5} />
        {marks
          .filter((m) => m <= scale.vMax)
          .flatMap((m) => [m, -m])
          .map((m) => {
            const px = x(normalize(m, scale));
            return <line key={`m${m}`} className="legend-mark" x1={px} x2={px} y1={2} y2={2 + H} />;
          })}
        {tickValues.map((v) => {
          const px = x(normalize(v, scale));
          return (
            <g key={v} className="tick">
              <line x1={px} x2={px} y1={H + 2} y2={H + 6} />
              <text x={px} y={H + 18} textAnchor="middle">
                {formatTick(v * displayFactor)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span>{label}</span>
        {maskLabel && (
          <span className="legend-mask">
            <i style={{ background: `rgb(${MASK_COLOR.join(",")})` }} /> {maskLabel}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
