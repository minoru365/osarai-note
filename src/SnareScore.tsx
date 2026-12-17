import {
  TIME_SIGNATURE_META,
  type SnareBar,
  type SnareScoreItem,
  type SnareTimeSignature,
} from "./snarePatterns";

export type NoteVisualResult = "perfect" | "good" | "wrong-hand";

type Props = {
  bars: readonly SnareBar[];
  timeSignature: SnareTimeSignature;
  /** Current global 16th-note step across all bars (-1 when idle). */
  activeGlobalStep: number;
  /** Map keyed by `${barIndex}:${itemIndex}` for hit feedback on the score. */
  noteResults: ReadonlyMap<string, NoteVisualResult>;
};

type PlacedItem = {
  barIndex: number;
  itemIndex: number;
  stepInBar: number;
  globalStep: number;
  endGlobalStep: number;
  item: SnareScoreItem;
  x: number;
  width: number;
  beamGroup: number;
};

const STAFF_Y = 72;
const STEM_TOP_Y = 34;
const ROW_WIDTH = 760;
const ROW_HEIGHT = 134;

function isDotted(duration: number): boolean {
  return duration === 3 || duration === 6 || duration === 12;
}

function isHollowHead(duration: number): boolean {
  return duration === 8 || duration === 12 || duration === 16;
}

function isBeamableNote(item: SnareScoreItem): boolean {
  return item.kind === "note" && (item.duration === 1 || item.duration === 2);
}

function renderRest(item: Extract<SnareScoreItem, { kind: "rest" }>, x: number, active: boolean) {
  const color = active ? "#b85c00" : "#3a5147";
  if (item.duration >= 8) {
    // Half rest sits on top of the rhythm line
    return (
      <g>
        <rect x={x - 10} y={STAFF_Y - 7} width={20} height={7} rx={1.5} fill={color} />
      </g>
    );
  }
  if (item.duration === 4 || item.duration === 6) {
    // Quarter rest glyph
    return (
      <g>
        <path
          d={`M ${x - 3} ${STAFF_Y - 16} L ${x + 5} ${STAFF_Y - 7} L ${x - 4} ${STAFF_Y + 1} L ${x + 5} ${STAFF_Y + 9} C ${x - 2} ${STAFF_Y + 10}, ${x - 3} ${STAFF_Y + 16}, ${x + 2} ${STAFF_Y + 19}`}
          fill="none"
          stroke={color}
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {item.duration === 6 && <circle cx={x + 11} cy={STAFF_Y - 4} r={2.5} fill={color} />}
      </g>
    );
  }
  if (item.duration === 2 || item.duration === 3) {
    // Eighth rest glyph
    return (
      <g>
        <circle cx={x - 3} cy={STAFF_Y - 8} r={3.5} fill={color} />
        <path
          d={`M ${x - 1} ${STAFF_Y - 6} Q ${x + 5} ${STAFF_Y - 7} ${x + 6} ${STAFF_Y - 12} L ${x - 2} ${STAFF_Y + 13}`}
          fill="none"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        {item.duration === 3 && <circle cx={x + 10} cy={STAFF_Y - 6} r={2.4} fill={color} />}
      </g>
    );
  }
  // 16th rest
  return (
    <g>
      <circle cx={x - 2} cy={STAFF_Y - 11} r={3} fill={color} />
      <circle cx={x - 4} cy={STAFF_Y - 2} r={3} fill={color} />
      <path
        d={`M ${x + 5} ${STAFF_Y - 14} L ${x - 4} ${STAFF_Y + 14}`}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </g>
  );
}

function renderTimeSignature(timeSignature: SnareTimeSignature, x: number) {
  const [top, bottom] = timeSignature.split("/");
  return (
    <g aria-label={`${timeSignature}拍子`}>
      <text x={x} y={STAFF_Y - 5} textAnchor="middle" className="snare-svg-timesig">
        {top}
      </text>
      <text x={x} y={STAFF_Y + 21} textAnchor="middle" className="snare-svg-timesig">
        {bottom}
      </text>
    </g>
  );
}

function buildBeamRuns(items: PlacedItem[]): PlacedItem[][] {
  const runs: PlacedItem[][] = [];
  let current: PlacedItem[] = [];
  for (const placed of items) {
    if (isBeamableNote(placed.item)) {
      if (current.length === 0 || current[0].beamGroup === placed.beamGroup) {
        current.push(placed);
      } else {
        if (current.length >= 2) runs.push(current);
        current = [placed];
      }
    } else {
      if (current.length >= 2) runs.push(current);
      current = [];
    }
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

export function SnareScore({ bars, timeSignature, activeGlobalStep, noteResults }: Props) {
  const meta = TIME_SIGNATURE_META[timeSignature];
  // Group into rows of 2 bars so notation stays large and readable on tablets & phones
  const rows: { barIndices: number[] }[] = [];
  for (let i = 0; i < bars.length; i += 2) {
    rows.push({ barIndices: i + 1 < bars.length ? [i, i + 1] : [i] });
  }

  return (
    <div className="snare-score-sheet" role="region" aria-label="スネアドラムのリズム譜">
      {rows.map((row, rowIdx) => {
        const leftInset = rowIdx === 0 ? 74 : 26;
        const rightInset = 20;
        const usableWidth = ROW_WIDTH - leftInset - rightInset;
        const barWidth = usableWidth / row.barIndices.length;

        const placedByBar: PlacedItem[][] = row.barIndices.map((barIndex, localIdx) => {
          const bar = bars[barIndex];
          const barStartX = leftInset + localIdx * barWidth;
          const innerPadLeft = 22;
          const innerPadRight = 18;
          const innerWidth = barWidth - innerPadLeft - innerPadRight;
          let step = 0;
          const placed: PlacedItem[] = [];
          bar.forEach((item, itemIndex) => {
            const fracStart = step / meta.stepsPerBar;
            const fracWidth = item.duration / meta.stepsPerBar;
            const x = barStartX + innerPadLeft + fracStart * innerWidth + Math.min(18, fracWidth * innerWidth * 0.25);
            const globalStep = barIndex * meta.stepsPerBar + step;
            placed.push({
              barIndex,
              itemIndex,
              stepInBar: step,
              globalStep,
              endGlobalStep: globalStep + item.duration,
              item,
              x,
              width: fracWidth * innerWidth,
              beamGroup: Math.floor(step / meta.beamGroupSteps),
            });
            step += item.duration;
          });
          return placed;
        });

        const isLastRow = rowIdx === rows.length - 1;

        return (
          <svg
            key={rowIdx}
            className="snare-score-svg"
            viewBox={`0 0 ${ROW_WIDTH} ${ROW_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="false"
          >
            {/* Single-line percussion staff */}
            <line
              x1={14}
              y1={STAFF_Y}
              x2={ROW_WIDTH - rightInset}
              y2={STAFF_Y}
              stroke="#5c7368"
              strokeWidth={2}
            />

            {/* Left percussion clef & time signature on first row */}
            {rowIdx === 0 ? (
              <g>
                <rect x={18} y={STAFF_Y - 12} width={4} height={24} rx={1} fill="#264036" />
                <rect x={25} y={STAFF_Y - 12} width={4} height={24} rx={1} fill="#264036" />
                {renderTimeSignature(timeSignature, 50)}
              </g>
            ) : (
              <line x1={14} y1={STAFF_Y - 18} x2={14} y2={STAFF_Y + 18} stroke="#445c52" strokeWidth={2} />
            )}

            {/* Bar numbers & barlines */}
            {row.barIndices.map((barIndex, localIdx) => {
              const barStartX = leftInset + localIdx * barWidth;
              const barEndX = barStartX + barWidth;
              const isFinalBar = isLastRow && localIdx === row.barIndices.length - 1;
              return (
                <g key={barIndex}>
                  <text x={barStartX + 6} y={16} className="snare-svg-barnum">
                    {barIndex + 1}
                  </text>
                  {localIdx > 0 && (
                    <line
                      x1={barStartX}
                      y1={STAFF_Y - 22}
                      x2={barStartX}
                      y2={STAFF_Y + 22}
                      stroke="#5c7368"
                      strokeWidth={2}
                    />
                  )}
                  {isFinalBar ? (
                    <g>
                      <line x1={barEndX - 8} y1={STAFF_Y - 22} x2={barEndX - 8} y2={STAFF_Y + 22} stroke="#264036" strokeWidth={2} />
                      <line x1={barEndX - 2} y1={STAFF_Y - 22} x2={barEndX - 2} y2={STAFF_Y + 22} stroke="#264036" strokeWidth={5} />
                    </g>
                  ) : (
                    localIdx === row.barIndices.length - 1 && (
                      <line x1={barEndX} y1={STAFF_Y - 22} x2={barEndX} y2={STAFF_Y + 22} stroke="#5c7368" strokeWidth={2} />
                    )
                  )}
                </g>
              );
            })}

            {/* Notes, rests, beams, sticking, prep stars */}
            {placedByBar.map((barItems, bIdx) => {
              const beamRuns = buildBeamRuns(barItems);
              const beamedKeys = new Set<string>();
              beamRuns.forEach((run) => run.forEach((p) => beamedKeys.add(`${p.barIndex}:${p.itemIndex}`)));

              return (
                <g key={bIdx}>
                  {/* Beam bars */}
                  {beamRuns.map((run, rIdx) => {
                    const first = run[0];
                    const last = run[run.length - 1];
                    const x1 = first.x + 7;
                    const x2 = last.x + 7;
                    // Secondary 16th-note beams
                    const subBeams: { sx1: number; sx2: number }[] = [];
                    for (let i = 0; i < run.length; i += 1) {
                      if (run[i].item.duration !== 1) continue;
                      const prevIs16 = i > 0 && run[i - 1].item.duration === 1;
                      const nextIs16 = i + 1 < run.length && run[i + 1].item.duration === 1;
                      if (nextIs16) {
                        subBeams.push({ sx1: run[i].x + 7, sx2: run[i + 1].x + 7 });
                      } else if (!prevIs16) {
                        // Partial stub beam for single 16th inside a mixed beam
                        const dir = i === 0 ? 1 : -1;
                        subBeams.push({ sx1: run[i].x + 7, sx2: run[i].x + 7 + dir * 11 });
                      }
                    }

                    return (
                      <g key={rIdx}>
                        <line x1={x1} y1={STEM_TOP_Y} x2={x2} y2={STEM_TOP_Y} stroke="#1f3a30" strokeWidth={5} strokeLinecap="butt" />
                        {subBeams.map((sb, sIdx) => (
                          <line
                            key={sIdx}
                            x1={sb.sx1}
                            y1={STEM_TOP_Y + 8}
                            x2={sb.sx2}
                            y2={STEM_TOP_Y + 8}
                            stroke="#1f3a30"
                            strokeWidth={4.5}
                            strokeLinecap="butt"
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* Individual items */}
                  {barItems.map((placed) => {
                    const key = `${placed.barIndex}:${placed.itemIndex}`;
                    const isActive = activeGlobalStep >= placed.globalStep && activeGlobalStep < placed.endGlobalStep;
                    const result = noteResults.get(key);
                    const { item, x } = placed;

                    return (
                      <g key={key}>
                        {/* Active highlight pill */}
                        {isActive && (
                          <rect
                            x={x - 18}
                            y={20}
                            width={36}
                            height={104}
                            rx={12}
                            fill={item.kind === "rest" && item.prep ? "rgba(245, 179, 53, 0.28)" : "rgba(255, 206, 86, 0.34)"}
                            stroke="#e29b25"
                            strokeWidth={2}
                          />
                        )}

                        {/* Hit result glow ring */}
                        {result && item.kind === "note" && (
                          <circle
                            cx={x}
                            cy={STAFF_Y}
                            r={14}
                            fill={
                              result === "perfect"
                                ? "rgba(42, 163, 114, 0.24)"
                                : result === "good"
                                  ? "rgba(232, 168, 42, 0.24)"
                                  : "rgba(217, 107, 43, 0.24)"
                            }
                            stroke={
                              result === "perfect"
                                ? "#25986a"
                                : result === "good"
                                  ? "#d4931d"
                                  : "#c95b1e"
                            }
                            strokeWidth={2}
                          />
                        )}

                        {/* Prep star (☆) above rest or note */}
                        {item.prep && (
                          <text
                            x={x}
                            y={28}
                            textAnchor="middle"
                            className={`snare-svg-prep${isActive ? " is-active" : ""}`}
                          >
                            ☆
                          </text>
                        )}

                        {/* Accent mark (>) */}
                        {item.kind === "note" && item.accent && (
                          <text x={x} y={24} textAnchor="middle" className="snare-svg-accent">
                            &gt;
                          </text>
                        )}

                        {item.kind === "rest" ? (
                          renderRest(item, x, isActive)
                        ) : (
                          <g>
                            {/* Stem */}
                            {item.duration < 16 && (
                              <line
                                x1={x + 7}
                                y1={STAFF_Y - 2}
                                x2={x + 7}
                                y2={STEM_TOP_Y}
                                stroke={isActive ? "#b85c00" : "#1f3a30"}
                                strokeWidth={2.4}
                              />
                            )}
                            {/* Unbeamed flag for standalone 8th or 16th */}
                            {!beamedKeys.has(key) && item.duration <= 2 && (
                              <path
                                d={`M ${x + 7} ${STEM_TOP_Y} C ${x + 17} ${STEM_TOP_Y + 5}, ${x + 18} ${STEM_TOP_Y + 14}, ${x + 12} ${STEM_TOP_Y + 20}`}
                                fill="none"
                                stroke={isActive ? "#b85c00" : "#1f3a30"}
                                strokeWidth={2.6}
                                strokeLinecap="round"
                              />
                            )}
                            {!beamedKeys.has(key) && item.duration === 1 && (
                              <path
                                d={`M ${x + 7} ${STEM_TOP_Y + 8} C ${x + 17} ${STEM_TOP_Y + 13}, ${x + 18} ${STEM_TOP_Y + 21}, ${x + 12} ${STEM_TOP_Y + 27}`}
                                fill="none"
                                stroke={isActive ? "#b85c00" : "#1f3a30"}
                                strokeWidth={2.6}
                                strokeLinecap="round"
                              />
                            )}

                            {/* Note head */}
                            <ellipse
                              cx={x}
                              cy={STAFF_Y}
                              rx={8}
                              ry={5.8}
                              transform={`rotate(-18 ${x} ${STAFF_Y})`}
                              fill={isHollowHead(item.duration) ? "#fff" : isActive ? "#c96a00" : "#1f3a30"}
                              stroke={isActive ? "#c96a00" : "#1f3a30"}
                              strokeWidth={isHollowHead(item.duration) ? 2.8 : 1.2}
                            />

                            {/* Augmentation dot */}
                            {isDotted(item.duration) && (
                              <circle cx={x + 13} cy={STAFF_Y - 2} r={2.6} fill={isActive ? "#c96a00" : "#1f3a30"} />
                            )}

                            {/* Hand sticking badge (R / L) */}
                            <g transform={`translate(${x}, ${STAFF_Y + 34})`}>
                              <circle
                                cx={0}
                                cy={0}
                                r={12}
                                fill={item.hand === "R" ? "#2f755c" : "#c47812"}
                                stroke={isActive ? "#ffbe3b" : "none"}
                                strokeWidth={isActive ? 2.5 : 0}
                              />
                              <text
                                x={0}
                                y={5}
                                textAnchor="middle"
                                className="snare-svg-hand"
                              >
                                {item.hand}
                              </text>
                            </g>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        );
      })}
    </div>
  );
}
