/**
 * Chapter 4's intuition sketches: plain 2D drawings shown before the formulas. Schematic, not to
 * scale, not CoilStellaration data. Colours: green = coil, dashed near-black = the plasma boundary
 * (a target shape), purple = coil-to-plasma distance, orange = coil-to-coil distance.
 */

/**
 * Low vs high curvature. Each bend is a quadratic Bézier from (cx − w, y0) through the control
 * point (cx, y0 − 2d) to (cx + w, y0): the parabola y = y0 − d + d·(x − cx)²/w², with its vertex
 * d above the ends. Its radius of curvature at the vertex is w²/(2d); the drawn circle has that
 * radius and touches the bend at its vertex (the osculating circle).
 */
function Bend({ cx, halfWidth, depth, baseY }: { cx: number; halfWidth: number; depth: number; baseY: number }) {
  // Vertex at (cx, baseY − depth); control point at twice the depth.
  const vy = baseY - depth;
  const radius = (halfWidth * halfWidth) / (2 * depth);
  return (
    <g>
      <circle cx={cx} cy={vy + radius} r={radius} className="sk-circle" />
      <line x1={cx} y1={vy} x2={cx} y2={vy + radius} className="sk-radius" />
      <path d={`M ${cx - halfWidth} ${baseY} Q ${cx} ${baseY - 2 * depth} ${cx + halfWidth} ${baseY}`} className="ill-coil" />
    </g>
  );
}

export function CurvatureSketch() {
  return (
    <svg viewBox="0 66 440 104" className="illustration" role="img" aria-label="Two coil bends: a gentle one with a large touching circle (low curvature) and a sharp one with a small touching circle (high curvature)">
      <defs>
        <clipPath id="sk-curv-left">
          <rect x="0" y="0" width="216" height="128" />
        </clipPath>
        <clipPath id="sk-curv-right">
          <rect x="224" y="0" width="216" height="128" />
        </clipPath>
      </defs>
      <g clipPath="url(#sk-curv-left)">
        <Bend cx={110} halfWidth={80} depth={18} baseY={110} />
      </g>
      <g clipPath="url(#sk-curv-right)">
        <Bend cx={330} halfWidth={34} depth={40} baseY={120} />
      </g>
      <text x="110" y="146" textAnchor="middle" className="sk-label">low curvature: large circle</text>
      <text x="110" y="162" textAnchor="middle" className="sk-note">gentle bend, easy to wind</text>
      <text x="330" y="146" textAnchor="middle" className="sk-label">high curvature: small circle</text>
      <text x="330" y="162" textAnchor="middle" className="sk-note">sharp bend, hard to build</text>
    </svg>
  );
}

function Gap({ x1, y1, x2, y2, className }: { x1: number; y1: number; x2: number; y2: number; className: string }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} className={className} markerStart={`url(#${className}-head)`} markerEnd={`url(#${className}-head)`} />;
}

export function DistanceSketch() {
  // Right panel: coils seen from above, crossing the plasma ring radially.
  const cx = 330, cy = 72, rIn = 34, rOut = 70, n = 8;
  const coils = Array.from({ length: n }, (_, k) => (2 * Math.PI * (k + 0.5)) / n);
  const at = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [ax, ay] = at(rIn, coils[n - 3]), [bx, by] = at(rIn, coils[n - 2]);
  return (
    <svg viewBox="0 0 440 170" className="illustration" role="img" aria-label="Two distances: from a coil to the plasma boundary (a cross-section), and between two neighbouring coils (seen from above)">
      <defs>
        {["sk-gap-plasma", "sk-gap-coil"].map((id) => (
          <marker key={id} id={`${id}-head`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 Z" className={`${id}-fill`} />
          </marker>
        ))}
      </defs>
      {/* Left: a cross-section. The plasma boundary (dashed) inside one coil (green). */}
      <ellipse cx="118" cy="72" rx="36" ry="52" className="sk-boundary" />
      <ellipse cx="128" cy="72" rx="74" ry="64" className="ill-coil" />
      <Gap x1={82} y1={72} x2={55} y2={72} className="sk-gap-plasma" />
      <text x="110" y="152" textAnchor="middle" className="sk-label sk-plasma">coil to plasma</text>
      <text x="110" y="166" textAnchor="middle" className="sk-note">cross-section: the smallest gap</text>

      {/* Right: from above. The plasma ring (dashed) and the coils crossing it. */}
      <circle cx={cx} cy={cy} r={44} className="sk-boundary" />
      <circle cx={cx} cy={cy} r={60} className="sk-boundary" />
      {coils.map((a, k) => {
        const [x1, y1] = at(rIn, a), [x2, y2] = at(rOut, a);
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="ill-coil" />;
      })}
      <Gap x1={ax} y1={ay} x2={bx} y2={by} className="sk-gap-coil" />
      <text x="330" y="152" textAnchor="middle" className="sk-label sk-coil">coil to coil</text>
      <text x="330" y="166" textAnchor="middle" className="sk-note">from above: neighbours are closest inside</text>
    </svg>
  );
}
