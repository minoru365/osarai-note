export type SnareHand = "L" | "R";

export type SnareTimeSignature = "4/4" | "2/4" | "2/2" | "3/4" | "6/8";

export type SnareCategory = "きほん" | "2/4拍子" | "4/4拍子" | "2/2拍子" | "3/4拍子" | "6/8拍子";

/** Duration in 16th-note steps (1=16th, 2=8th, 3=dotted 8th, 4=quarter, 6=dotted quarter, 8=half, 12=dotted half, 16=whole). */
export type SnareDuration = 1 | 2 | 3 | 4 | 6 | 8 | 12 | 16;

export type SnareScoreItem =
  | { kind: "note"; duration: SnareDuration; hand: SnareHand; accent?: boolean; prep?: boolean }
  | { kind: "rest"; duration: SnareDuration; prep?: boolean };

export type SnareBar = readonly SnareScoreItem[];

export type SnarePattern = {
  id: string;
  name: string;
  category: SnareCategory;
  timeSignature: SnareTimeSignature;
  defaultBpm: number;
  bpmUnitLabel: string;
  canFlipHands: boolean;
  description: string;
  tip?: string;
  bars: readonly SnareBar[];
};

export type TimeSignatureMeta = {
  stepsPerBar: number;
  beatsPerBar: number;
  stepsPerBeat: number;
  /** Steps within a bar that receive a strong metronome click. */
  strongClickSteps: readonly number[];
  /** Steps within a bar that receive any metronome click. */
  clickSteps: readonly number[];
  /** Beam group size in 16th-note steps for SVG notation. */
  beamGroupSteps: number;
};

export const TIME_SIGNATURE_META: Record<SnareTimeSignature, TimeSignatureMeta> = {
  "4/4": {
    stepsPerBar: 16,
    beatsPerBar: 4,
    stepsPerBeat: 4,
    strongClickSteps: [0],
    clickSteps: [0, 4, 8, 12],
    beamGroupSteps: 4,
  },
  "2/4": {
    stepsPerBar: 8,
    beatsPerBar: 2,
    stepsPerBeat: 4,
    strongClickSteps: [0],
    clickSteps: [0, 4],
    beamGroupSteps: 4,
  },
  "2/2": {
    stepsPerBar: 16,
    beatsPerBar: 2,
    stepsPerBeat: 8,
    strongClickSteps: [0],
    clickSteps: [0, 8],
    beamGroupSteps: 4,
  },
  "3/4": {
    stepsPerBar: 12,
    beatsPerBar: 3,
    stepsPerBeat: 4,
    strongClickSteps: [0],
    clickSteps: [0, 4, 8],
    beamGroupSteps: 4,
  },
  "6/8": {
    stepsPerBar: 12,
    beatsPerBar: 6,
    stepsPerBeat: 2,
    strongClickSteps: [0, 6],
    clickSteps: [0, 2, 4, 6, 8, 10],
    beamGroupSteps: 6,
  },
};

export const SNARE_CATEGORIES: readonly SnareCategory[] = [
  "きほん",
  "2/4拍子",
  "4/4拍子",
  "2/2拍子",
  "3/4拍子",
  "6/8拍子",
];

export const SNARE_COMPLETION_POINTS = 3;

const n = (duration: SnareDuration, hand: SnareHand, opts?: { accent?: boolean; prep?: boolean }): SnareScoreItem => ({
  kind: "note",
  duration,
  hand,
  ...(opts?.accent ? { accent: true } : {}),
  ...(opts?.prep ? { prep: true } : {}),
});

const r = (duration: SnareDuration, prep = false): SnareScoreItem => ({
  kind: "rest",
  duration,
  ...(prep ? { prep: true } : {}),
});

export const SNARE_PATTERNS: readonly SnarePattern[] = [
  // ---- きほん（1つ打ち・4/4） ----
  {
    id: "basic-right-hand",
    name: "右手の1つ打ち（休符と予動☆）",
    category: "きほん",
    timeSignature: "4/4",
    defaultBpm: 80,
    bpmUnitLabel: "♩",
    canFlipHands: false,
    description: "右手だけで1つずつしっかり打ち込もう。☆の休符でバチを上げる準備！",
    tip: "☆マークの休符は「予動」：次の音に向けてバチを上げる合図だよ",
    bars: [
      [n(4, "R"), n(4, "R"), n(4, "R"), r(4, true)],
      [n(4, "R"), n(4, "R"), r(4, true), n(4, "R")],
      [n(4, "R"), r(4, true), n(4, "R"), n(4, "R")],
      [n(4, "R"), r(4, true), n(4, "R"), r(4, true)],
    ],
  },
  {
    id: "basic-left-hand",
    name: "左手の1つ打ち（休符と予動☆）",
    category: "きほん",
    timeSignature: "4/4",
    defaultBpm: 80,
    bpmUnitLabel: "♩",
    canFlipHands: false,
    description: "左手だけで右手と同じくらいの大きさ・粒で打つ練習だよ。",
    tip: "☆のところで手首からふわっと上げて、スッと打ち込もう",
    bars: [
      [n(4, "L"), n(4, "L"), n(4, "L"), r(4, true)],
      [n(4, "L"), r(4, true), n(4, "L"), n(4, "L")],
      [n(4, "L"), n(4, "L"), r(4, true), n(4, "L")],
      [r(4, true), n(4, "L"), n(4, "L"), r(4, true)],
    ],
  },
  {
    id: "basic-both-alt",
    name: "両手の1つ打ち（R・L交互）",
    category: "きほん",
    timeSignature: "4/4",
    defaultBpm: 84,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "休符のあとでも手順をまちがえずに、R・Lを交互にたたこう。",
    tip: "R始まりに慣れたら「Lスタート」に切り替えて両方練習しよう！",
    bars: [
      [n(4, "R"), n(4, "L"), n(4, "R"), n(4, "L")],
      [n(4, "R"), n(4, "L"), n(4, "R"), r(4, true)],
      [n(4, "L"), n(4, "R"), r(4, true), n(4, "L")],
      [n(4, "R"), r(4, true), n(4, "L"), r(4, true)],
    ],
  },
  {
    id: "basic-eighth-flow",
    name: "4分と8分の切り替え",
    category: "きほん",
    timeSignature: "4/4",
    defaultBpm: 80,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "4分音符から8分音符に変わっても、テンポが速くなったり遅くなったりしないように！",
    tip: "4分音符のときも心の中で「1ト・2ト・3ト・4ト」と数えよう",
    bars: [
      [n(4, "R"), n(4, "L"), n(4, "R"), n(4, "L")],
      [n(2, "R"), n(2, "L"), n(2, "R"), n(2, "L"), n(2, "R"), n(2, "L"), n(2, "R"), n(2, "L")],
      [n(4, "R"), n(2, "L"), n(2, "R"), n(4, "L"), n(2, "R"), n(2, "L")],
      [n(2, "R"), n(2, "L"), n(4, "R"), n(4, "L"), r(4, true)],
    ],
  },

  // ---- 2/4拍子 ----
  {
    id: "two-four-eighth",
    name: "2/4 8分音符と休符",
    category: "2/4拍子",
    timeSignature: "2/4",
    defaultBpm: 88,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "2拍子のリズムに乗って、4分・8分・休符をテンポよくたたこう。",
    bars: [
      [n(4, "R"), n(2, "L"), n(2, "R")],
      [n(2, "L"), n(2, "R"), n(4, "L")],
      [n(4, "R"), r(2), n(2, "L")],
      [n(2, "R"), n(2, "L"), n(4, "R")],
    ],
  },
  {
    id: "two-four-sixteenth",
    name: "2/4 16分音符ミックス",
    category: "2/4拍子",
    timeSignature: "2/4",
    defaultBpm: 76,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "16分音符（タカタカ）のあと8分・4分へ移るときに遅れないように気をつけよう。",
    tip: "16分音符がきれいに打てる速さにテンポを合わせてから始めよう",
    bars: [
      [n(1, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(4, "R")],
      [n(2, "L"), n(2, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(1, "R")],
      [n(1, "L"), n(1, "R"), n(1, "L"), n(1, "R"), n(2, "L"), n(2, "R")],
      [n(4, "L"), r(4, true)],
    ],
  },
  {
    id: "two-four-mixed",
    name: "2/4 タタカ・タカタ練習",
    category: "2/4拍子",
    timeSignature: "2/4",
    defaultBpm: 80,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "8分と16分のくみあわせ（タタカ／タカタ）を粒をそろえてたたこう！",
    bars: [
      [n(2, "R"), n(1, "L"), n(1, "R"), n(4, "L")],
      [n(1, "R"), n(1, "L"), n(2, "R"), n(2, "L"), n(2, "R")],
      [n(2, "L"), n(1, "R"), n(1, "L"), n(2, "R"), n(2, "L")],
      [n(1, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(4, "R")],
    ],
  },

  // ---- 4/4拍子 ----
  {
    id: "four-four-syncopation",
    name: "4/4 8分休符とうら拍",
    category: "4/4拍子",
    timeSignature: "4/4",
    defaultBpm: 88,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "8分休符のあとの「うら拍」にしっかり入る練習だよ。",
    tip: "メトロノームの「カッ」のあとに「タッ」と入る感覚をつかもう",
    bars: [
      [n(4, "R"), r(2), n(2, "L"), n(4, "R"), n(4, "L")],
      [r(2), n(2, "R"), n(4, "L"), r(2), n(2, "R"), n(4, "L")],
      [n(2, "R"), n(2, "L"), r(2), n(2, "R"), n(2, "L"), n(2, "R"), n(4, "L")],
      [n(4, "R"), n(2, "L"), n(2, "R"), n(4, "L"), r(4, true)],
    ],
  },
  {
    id: "four-four-sixteenth",
    name: "4/4 16分と休符フレーズ",
    category: "4/4拍子",
    timeSignature: "4/4",
    defaultBpm: 76,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "4/4拍子の中で16分音符・8分音符・休符をメリハリよくたたき分けよう。",
    bars: [
      [n(1, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(4, "R"), n(2, "L"), n(2, "R"), n(4, "L")],
      [n(4, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(1, "R"), n(4, "L"), r(4, true)],
      [n(2, "R"), n(1, "L"), n(1, "R"), n(2, "L"), n(2, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(1, "R"), n(4, "L")],
      [n(4, "R"), r(2), n(2, "L"), n(1, "R"), n(1, "L"), n(1, "R"), n(1, "L"), n(4, "R")],
    ],
  },
  {
    id: "four-four-paradiddle",
    name: "パラディドル（R L R R / L R L L）",
    category: "4/4拍子",
    timeSignature: "4/4",
    defaultBpm: 80,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "スネアの定番ルーディメンツ！アクセントの位置を意識してなめらかに。",
    bars: [
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(2, "R"), n(2, "L", { accent: true }), n(2, "R"), n(2, "L"), n(2, "L")],
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(2, "R"), n(2, "L", { accent: true }), n(2, "R"), n(2, "L"), n(2, "L")],
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(2, "R"), n(4, "L", { accent: true }), n(4, "R")],
      [n(2, "L", { accent: true }), n(2, "R"), n(2, "L"), n(2, "L"), n(4, "R", { accent: true }), r(4, true)],
    ],
  },

  // ---- 2/2拍子（¢） ----
  {
    id: "cut-time-basic",
    name: "2/2拍子（¢）2分と4分",
    category: "2/2拍子",
    timeSignature: "2/2",
    defaultBpm: 72,
    bpmUnitLabel: "𝅗𝅥",
    canFlipHands: true,
    description: "2分音符を1拍として「1・2」と大きく数えよう。2分休符の長さに注意！",
    tip: "2/2拍子では2分音符が1拍、4分音符は半拍になるよ",
    bars: [
      [n(8, "R"), n(8, "L")],
      [n(4, "R"), n(4, "L"), n(8, "R")],
      [n(8, "L"), n(4, "R"), n(4, "L")],
      [n(4, "R"), n(4, "L"), r(8, true)],
    ],
  },
  {
    id: "cut-time-eighth",
    name: "2/2拍子（¢）8分ミックス",
    category: "2/2拍子",
    timeSignature: "2/2",
    defaultBpm: 68,
    bpmUnitLabel: "𝅗𝅥",
    canFlipHands: true,
    description: "大きな2拍子を感じながら、4分と8分音符を軽快にたたこう。",
    bars: [
      [n(4, "R"), n(2, "L"), n(2, "R"), n(8, "L")],
      [n(2, "R"), n(2, "L"), n(4, "R"), n(4, "L"), n(4, "R")],
      [n(8, "L"), n(2, "R"), n(2, "L"), n(4, "R")],
      [n(4, "L"), n(4, "R"), n(8, "L")],
    ],
  },

  // ---- 3/4拍子 ----
  {
    id: "three-four-waltz",
    name: "3/4拍子 休符と予動☆",
    category: "3/4拍子",
    timeSignature: "3/4",
    defaultBpm: 100,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "3拍子では小節の頭のR・Lが入れ替わるよ！休符の予動☆も意識しよう。",
    tip: "「1・2・3」の3拍子：次の小節がどっちの手で始まるかよく見よう",
    bars: [
      [n(4, "R"), n(4, "L"), n(4, "R")],
      [n(4, "L"), n(4, "R"), r(4, true)],
      [n(4, "L"), r(4, true), n(4, "R")],
      [n(4, "L"), n(4, "R"), r(4, true)],
    ],
  },
  {
    id: "three-four-eighth",
    name: "3/4拍子 8分音符フレーズ",
    category: "3/4拍子",
    timeSignature: "3/4",
    defaultBpm: 92,
    bpmUnitLabel: "♩",
    canFlipHands: true,
    description: "3拍子の流れに乗って、4分と8分音符をきれいにたたき分けよう。",
    bars: [
      [n(4, "R"), n(2, "L"), n(2, "R"), n(4, "L")],
      [n(2, "R"), n(2, "L"), n(4, "R"), n(4, "L")],
      [n(4, "R"), n(2, "L"), n(2, "R"), n(2, "L"), n(2, "R")],
      [n(2, "L"), n(2, "R"), n(4, "L"), r(4, true)],
    ],
  },

  // ---- 6/8拍子 ----
  {
    id: "six-eight-accent",
    name: "6/8拍子 1・4拍アクセント",
    category: "6/8拍子",
    timeSignature: "6/8",
    defaultBpm: 120,
    bpmUnitLabel: "♪",
    canFlipHands: true,
    description: "「1・2・3・4・5・6」の1拍目と4拍目にしっかりアクセントをつけよう！",
    tip: "アクセントのあとの2音は弱く、でもリズムは均等に",
    bars: [
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(2, "L", { accent: true }), n(2, "R"), n(2, "L")],
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(2, "L", { accent: true }), n(2, "R"), n(2, "L")],
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(6, "L", { accent: true })],
      [n(2, "R", { accent: true }), n(2, "L"), n(2, "R"), n(4, "L", { accent: true }), r(2)],
    ],
  },
  {
    id: "six-eight-rhythm",
    name: "6/8拍子 付点と休符フレーズ",
    category: "6/8拍子",
    timeSignature: "6/8",
    defaultBpm: 112,
    bpmUnitLabel: "♪",
    canFlipHands: true,
    description: "付点4分音符（3つ分）と8分休符を正確に数えてたたこう。",
    tip: "長い音や休符が短くならないように、心の中で「1・2・3・4・5・6」",
    bars: [
      [n(2, "R"), n(2, "L"), n(2, "R"), n(6, "L")],
      [n(4, "R"), n(2, "L"), n(4, "R"), n(2, "L")],
      [n(2, "R"), r(2), n(2, "L"), n(2, "R"), n(2, "L"), n(2, "R")],
      [n(6, "L"), n(4, "R"), r(2)],
    ],
  },
];

export type ResolvedSnareNote = {
  barIndex: number;
  itemIndex: number;
  stepInBar: number;
  globalStep: number;
  hand: SnareHand;
  accent: boolean;
  duration: SnareDuration;
};

export function flipHand(hand: SnareHand): SnareHand {
  return hand === "R" ? "L" : "R";
}

export function getEffectiveBars(pattern: SnarePattern, flipHands: boolean): SnareBar[] {
  if (!flipHands || !pattern.canFlipHands) {
    return pattern.bars.map((bar) => [...bar]);
  }
  return pattern.bars.map((bar) =>
    bar.map((item) => (item.kind === "note" ? { ...item, hand: flipHand(item.hand) } : { ...item })),
  );
}

export function resolvePatternNotes(pattern: SnarePattern, flipHands = false): ResolvedSnareNote[] {
  const meta = TIME_SIGNATURE_META[pattern.timeSignature];
  const bars = getEffectiveBars(pattern, flipHands);
  const notes: ResolvedSnareNote[] = [];

  bars.forEach((bar, barIndex) => {
    let stepInBar = 0;
    bar.forEach((item, itemIndex) => {
      if (item.kind === "note") {
        notes.push({
          barIndex,
          itemIndex,
          stepInBar,
          globalStep: barIndex * meta.stepsPerBar + stepInBar,
          hand: item.hand,
          accent: Boolean(item.accent),
          duration: item.duration,
        });
      }
      stepInBar += item.duration;
    });
  });

  return notes;
}

export type SnareJudge = "perfect" | "good" | "wrong-hand" | "miss";

/**
 * Evaluates a hit against the nearest target note.
 * Kept generous enough for touch screens on tablets and phones.
 */
export function judgeSnareHit(
  deltaMs: number,
  expectedHand: SnareHand,
  actualHand: SnareHand,
): SnareJudge {
  const abs = Math.abs(deltaMs);
  if (abs > 230) return "miss";
  if (actualHand !== expectedHand) return "wrong-hand";
  if (abs <= 115) return "perfect";
  return "good";
}

/**
 * Duration of a single 16th-note step in milliseconds for a given BPM and time signature.
 * - 4/4, 2/4, 3/4: BPM counts quarter notes (4 steps per beat)
 * - 2/2: BPM counts half notes (8 steps per beat)
 * - 6/8: BPM counts eighth notes (2 steps per beat)
 */
export function stepDurationMs(bpm: number, timeSignature: SnareTimeSignature = "4/4"): number {
  const meta = TIME_SIGNATURE_META[timeSignature];
  return (60_000 / bpm) / meta.stepsPerBeat;
}

export type SnareRank = "perfect" | "great" | "good";

export function evaluateSnareRank(perfect: number, good: number, totalNotes: number): SnareRank {
  if (totalNotes <= 0) return "good";
  const okRate = (perfect + good) / totalNotes;
  const perfectRate = perfect / totalNotes;
  if (okRate >= 0.95 && perfectRate >= 0.75) return "perfect";
  if (okRate >= 0.75) return "great";
  return "good";
}
