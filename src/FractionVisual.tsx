import {
  formatFractionAccessible,
  type FractionValue,
  type FractionVisual,
} from "./fractionContent";

export function FractionText({ value, large = false }: { value: FractionValue; large?: boolean }) {
  const whole = value.whole ?? 0;
  const label = formatFractionAccessible(value);
  if (value.numerator === 0) {
    return (
      <span className={`frac-text ${large ? "frac-text-lg" : ""}`} aria-label={label}>
        <span className="frac-whole">{whole}</span>
      </span>
    );
  }
  return (
    <span className={`frac-text ${large ? "frac-text-lg" : ""}`} aria-label={label}>
      {whole > 0 && <span className="frac-whole">{whole}</span>}
      <span className="frac-stack" aria-hidden="true">
        <span className="frac-num">{value.numerator}</span>
        <span className="frac-bar" />
        <span className="frac-den">{value.denominator}</span>
      </span>
    </span>
  );
}

function TapeDiagram({ denominator, filledParts, totalWholes }: { denominator: number; filledParts: number; totalWholes: number }) {
  const barWidth = totalWholes === 1 ? 320 : totalWholes === 2 ? 168 : 114;
  const gap = 16;
  const totalWidth = totalWholes * barWidth + (totalWholes - 1) * gap + 24;
  const barHeight = 56;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 102`}
      className="frac-diagram-svg"
      role="img"
      aria-label={`1を${denominator}等分したテープ図。${filledParts}こ分に色がついています`}
    >
      {Array.from({ length: totalWholes }, (_, wholeIdx) => {
        const startX = 12 + wholeIdx * (barWidth + gap);
        const segW = barWidth / denominator;
        return (
          <g key={wholeIdx}>
            {Array.from({ length: denominator }, (_, partIdx) => {
              const globalPart = wholeIdx * denominator + partIdx;
              const filled = globalPart < filledParts;
              return (
                <rect
                  key={partIdx}
                  x={startX + partIdx * segW}
                  y={14}
                  width={segW}
                  height={barHeight}
                  fill={filled ? "#54a07f" : "#f7faf5"}
                  stroke="#2f5c4a"
                  strokeWidth="2"
                />
              );
            })}
            <text
              x={startX + barWidth / 2}
              y={92}
              textAnchor="middle"
              fontSize="16"
              fontWeight="700"
              fill="#3b5247"
            >
              1
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function CircleDiagram({ denominator, filledParts, totalWholes }: { denominator: number; filledParts: number; totalWholes: number }) {
  const r = 52;
  const spacing = 128;
  const width = totalWholes * spacing + 16;

  const sectorPath = (cx: number, cy: number, startAngle: number, endAngle: number) => {
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  };

  return (
    <svg
      viewBox={`0 0 ${width} 126`}
      className="frac-diagram-svg frac-circle-svg"
      role="img"
      aria-label={`1を${denominator}等分した円の図。${filledParts}こ分に色がついています`}
    >
      {Array.from({ length: totalWholes }, (_, wholeIdx) => {
        const cx = 8 + wholeIdx * spacing + spacing / 2;
        const cy = 63;
        return (
          <g key={wholeIdx}>
            {Array.from({ length: denominator }, (_, partIdx) => {
              const globalPart = wholeIdx * denominator + partIdx;
              const filled = globalPart < filledParts;
              const startAngle = -Math.PI / 2 + (partIdx * 2 * Math.PI) / denominator;
              const endAngle = -Math.PI / 2 + ((partIdx + 1) * 2 * Math.PI) / denominator;
              return (
                <path
                  key={partIdx}
                  d={sectorPath(cx, cy, startAngle, endAngle)}
                  fill={filled ? "#54a07f" : "#f7faf5"}
                  stroke="#2f5c4a"
                  strokeWidth="2"
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function NumberLineDiagram({ denominator, targetNumerator, maxWhole }: { denominator: number; targetNumerator: number; maxWhole: number }) {
  const width = 360;
  const padX = 24;
  const usableW = width - padX * 2;
  const totalTicks = maxWhole * denominator;
  const lineY = 66;
  const targetX = padX + (usableW * targetNumerator) / totalTicks;

  return (
    <svg
      viewBox={`0 0 ${width} 106`}
      className="frac-diagram-svg"
      role="img"
      aria-label={`0から${maxWhole}までの数直線。1を${denominator}等分した${targetNumerator}つめの位置に印があります`}
    >
      <line x1={padX} y1={lineY} x2={width - padX} y2={lineY} stroke="#2f5c4a" strokeWidth="3" />
      {Array.from({ length: totalTicks + 1 }, (_, tick) => {
        const x = padX + (usableW * tick) / totalTicks;
        const isWhole = tick % denominator === 0;
        const wholeNumber = tick / denominator;
        return (
          <g key={tick}>
            <line
              x1={x}
              y1={isWhole ? lineY - 12 : lineY - 7}
              x2={x}
              y2={isWhole ? lineY + 12 : lineY + 7}
              stroke="#2f5c4a"
              strokeWidth={isWhole ? "2.6" : "1.8"}
            />
            {isWhole && (
              <text
                x={x}
                y={lineY + 32}
                textAnchor="middle"
                fontSize="18"
                fontWeight="700"
                fill="#25332d"
              >
                {wholeNumber}
              </text>
            )}
          </g>
        );
      })}
      <polygon
        points={`${targetX},${lineY - 14} ${targetX - 9},${lineY - 30} ${targetX + 9},${lineY - 30}`}
        fill="#d9822b"
      />
      <text
        x={targetX}
        y={lineY - 36}
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="#9a5512"
      >
        ？
      </text>
    </svg>
  );
}

export function FractionVisualView({ visual }: { visual: FractionVisual }) {
  switch (visual.kind) {
    case "tape":
      return (
        <div className="frac-visual-box">
          <TapeDiagram
            denominator={visual.denominator}
            filledParts={visual.filledParts}
            totalWholes={visual.totalWholes}
          />
        </div>
      );
    case "circle":
      return (
        <div className="frac-visual-box">
          <CircleDiagram
            denominator={visual.denominator}
            filledParts={visual.filledParts}
            totalWholes={visual.totalWholes}
          />
        </div>
      );
    case "number-line":
      return (
        <div className="frac-visual-box">
          <NumberLineDiagram
            denominator={visual.denominator}
            targetNumerator={visual.targetNumerator}
            maxWhole={visual.maxWhole}
          />
        </div>
      );
    case "compare":
      return (
        <div className="frac-visual-box frac-math-row">
          <FractionText value={visual.left} large />
          <span className="frac-blank-box" aria-label="四角">□</span>
          <FractionText value={visual.right} large />
        </div>
      );
    case "expression":
      return (
        <div className="frac-visual-box frac-math-row">
          <FractionText value={visual.left} large />
          <span className="frac-op">{visual.operator}</span>
          <FractionText value={visual.right} large />
          <span className="frac-op">=</span>
          <span className="frac-blank-box" aria-label="はてな">？</span>
        </div>
      );
    case "single":
      return (
        <div className="frac-visual-box frac-math-row">
          <FractionText value={visual.fraction} large />
        </div>
      );
  }
}
