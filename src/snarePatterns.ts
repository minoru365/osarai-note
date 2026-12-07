export type SnareHand = "L" | "R";

export type SnareStepNote = {
  /** 0..15 (16th-note position in a 4/4 bar). */
  step: number;
  hand: SnareHand;
  accent?: boolean;
};

export type SnarePattern = {
  id: string;
  name: string;
  level: "きほん" | "ステップ" | "チャレンジ";
  defaultBpm: number;
  rhythmWords: string;
  description: string;
  notes: readonly SnareStepNote[];
};

export const SNARE_PRACTICE_BARS = 4;
export const SNARE_COMPLETION_POINTS = 3;

export const SNARE_PATTERNS: readonly SnarePattern[] = [
  {
    id: "quarter-alt",
    name: "4分音符（R L R L）",
    level: "きほん",
    defaultBpm: 80,
    rhythmWords: "タン・タン・タン・タン",
    description: "メトロノームに合わせて、みぎ・ひだり交互にたたこう。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 4, hand: "L" },
      { step: 8, hand: "R" },
      { step: 12, hand: "L" },
    ],
  },
  {
    id: "eighth-alt",
    name: "8分音符（タタ・タタ）",
    level: "きほん",
    defaultBpm: 76,
    rhythmWords: "タタ・タタ・タタ・タタ",
    description: "1拍に2回ずつ、一定の速さで交互にたたこう。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 2, hand: "L" },
      { step: 4, hand: "R" },
      { step: 6, hand: "L" },
      { step: 8, hand: "R" },
      { step: 10, hand: "L" },
      { step: 12, hand: "R" },
      { step: 14, hand: "L" },
    ],
  },
  {
    id: "rest-pattern-1",
    name: "休符リズム①（タン・タタ・タン・ウン）",
    level: "きほん",
    defaultBpm: 82,
    rhythmWords: "タン・タタ・タン・ウン",
    description: "4拍目はお休み（ウン）！ しっかり止めて次の1拍目へ。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 4, hand: "R" },
      { step: 6, hand: "L" },
      { step: 8, hand: "R" },
    ],
  },
  {
    id: "rest-pattern-2",
    name: "リズム②（タタ・タン・タタ・タン）",
    level: "ステップ",
    defaultBpm: 82,
    rhythmWords: "タタ・タン・タタ・タン",
    description: "8分音符と4分音符のくみあわせをリズムよくたたこう。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 2, hand: "L" },
      { step: 4, hand: "R" },
      { step: 8, hand: "R" },
      { step: 10, hand: "L" },
      { step: 12, hand: "R" },
    ],
  },
  {
    id: "double-stroke",
    name: "ダブルストローク（R R L L）",
    level: "ステップ",
    defaultBpm: 74,
    rhythmWords: "みぎ2回・ひだり2回",
    description: "同じ手で2回ずつ打つ基本ルーディメンツ。粒をそろえよう！",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 2, hand: "R" },
      { step: 4, hand: "L" },
      { step: 6, hand: "L" },
      { step: 8, hand: "R" },
      { step: 10, hand: "R" },
      { step: 12, hand: "L" },
      { step: 14, hand: "L" },
    ],
  },
  {
    id: "sixteenth-burst",
    name: "16分音符（タカタカ・タン）",
    level: "チャレンジ",
    defaultBpm: 68,
    rhythmWords: "タカタカ・タン・タカタカ・タン",
    description: "1拍に4回の細かい連打！ ゆっくりテンポから挑戦しよう。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 1, hand: "L" },
      { step: 2, hand: "R" },
      { step: 3, hand: "L" },
      { step: 4, hand: "R" },
      { step: 8, hand: "R", accent: true },
      { step: 9, hand: "L" },
      { step: 10, hand: "R" },
      { step: 11, hand: "L" },
      { step: 12, hand: "R" },
    ],
  },
  {
    id: "paradiddle",
    name: "パラディドル（R L R R / L R L L）",
    level: "チャレンジ",
    defaultBpm: 70,
    rhythmWords: "パ・ラ・ディ・ドル",
    description: "スネアの定番ルーディメンツ！ 1拍目と3拍目にアクセント。",
    notes: [
      { step: 0, hand: "R", accent: true },
      { step: 2, hand: "L" },
      { step: 4, hand: "R" },
      { step: 6, hand: "R" },
      { step: 8, hand: "L", accent: true },
      { step: 10, hand: "R" },
      { step: 12, hand: "L" },
      { step: 14, hand: "L" },
    ],
  },
];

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

export function stepDurationMs(bpm: number): number {
  return (60_000 / bpm) / 4;
}
