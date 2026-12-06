import type { MiniGameId } from "./storage/schema";

export type MiniGameInfo = {
  id: MiniGameId;
  title: string;
  tagline: string;
  description: string;
  cost: number;
  scoreUnit: string;
  badge: string;
};

export const MINI_GAMES: readonly MiniGameInfo[] = [
  {
    id: "whack-a-mole",
    title: "もぐらポン！",
    tagline: "でてきた もぐらを タップしよう",
    description: "25びょうのあいだに、あなからでてくる もぐらをポンッとたたこう！ きんのもぐらは30てん！",
    cost: 3,
    scoreUnit: "てん",
    badge: "スピード",
  },
  {
    id: "memory-match",
    title: "絵あわせメモリー",
    tagline: "おなじ絵のペアを ぜんぶみつけよう",
    description: "12まいのカードから、おなじ絵のペアを6くみみつけよう！ すくない回数ほど高とくてん！",
    cost: 3,
    scoreUnit: "てん",
    badge: "きおく",
  },
  {
    id: "color-sequence",
    title: "ひかりのじゅんばん",
    tagline: "ひかったじゅんばんに おしてみよう",
    description: "4つのパネルがひかるじゅんばんをおぼえて、おなじじゅんばんでタップしよう！",
    cost: 3,
    scoreUnit: "かい",
    badge: "リズム",
  },
  {
    id: "star-catch",
    title: "ほしぞらキャッチ",
    tagline: "ふってくる星を カゴでキャッチ！",
    description: "30びょうのあいだに、カゴをうごかして星をあつめよう！ きんの星は30てん！ どんぐりはよけよう。",
    cost: 5,
    scoreUnit: "てん",
    badge: "アクション",
  },
];

export function getMiniGameInfo(id: MiniGameId): MiniGameInfo {
  return MINI_GAMES.find((game) => game.id === id) ?? MINI_GAMES[0];
}

export const MEMORY_SYMBOLS = [
  { id: "chick", label: "ひよこ" },
  { id: "rabbit", label: "うさぎ" },
  { id: "fox", label: "きつね" },
  { id: "star", label: "ほし" },
  { id: "flower", label: "はな" },
  { id: "apple", label: "りんご" },
] as const;

export type MemorySymbolId = typeof MEMORY_SYMBOLS[number]["id"];

export type MemoryCard = {
  uid: string;
  symbol: MemorySymbolId;
  label: string;
};

export function createMemoryDeck(random: () => number = Math.random): MemoryCard[] {
  const deck: MemoryCard[] = [];
  MEMORY_SYMBOLS.forEach((item) => {
    deck.push({ uid: `${item.id}-a`, symbol: item.id, label: item.label });
    deck.push({ uid: `${item.id}-b`, symbol: item.id, label: item.label });
  });
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]];
  }
  return deck;
}

export function calculateMemoryScore(turns: number, elapsedSeconds: number): number {
  const safeTurns = Math.max(MEMORY_SYMBOLS.length, Math.floor(turns));
  const safeSeconds = Math.max(1, Math.floor(elapsedSeconds));
  const turnPenalty = (safeTurns - MEMORY_SYMBOLS.length) * 12;
  const timePenalty = Math.floor(safeSeconds / 3);
  return Math.max(40, 200 - turnPenalty - timePenalty);
}

export type MoleKind = "normal" | "golden";

export function scoreForMoleHit(kind: MoleKind, combo: number): number {
  const base = kind === "golden" ? 30 : 10;
  const comboBonus = Math.min(10, Math.max(0, combo - 1) * 2);
  return base + comboBonus;
}

export type SequencePadId = 0 | 1 | 2 | 3;

export function nextSequenceStep(
  previous: readonly SequencePadId[],
  random: () => number = Math.random,
): SequencePadId[] {
  const next = Math.floor(random() * 4) as SequencePadId;
  return [...previous, next];
}

export type CatchItemKind = "star" | "gold-star" | "acorn";

export function scoreForCatchItem(kind: CatchItemKind): number {
  if (kind === "gold-star") return 30;
  if (kind === "star") return 10;
  return 0;
}
