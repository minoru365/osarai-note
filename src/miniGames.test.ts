import { describe, expect, it } from "vitest";
import {
  MEMORY_SYMBOLS,
  MINI_GAMES,
  calculateMemoryScore,
  createMemoryDeck,
  nextSequenceStep,
  scoreForCatchItem,
  scoreForMoleHit,
} from "./miniGames";

describe("miniGames", () => {
  it("ミニゲーム一覧に正の消費ポイントと固有IDがある", () => {
    expect(MINI_GAMES.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(MINI_GAMES.map((game) => game.id));
    expect(ids.size).toBe(MINI_GAMES.length);
    for (const game of MINI_GAMES) {
      expect(Number.isInteger(game.cost) && game.cost > 0).toBe(true);
    }
  });

  it("絵あわせデッキが各絵柄2枚ずつの12枚で構成される", () => {
    const deck = createMemoryDeck(() => 0.3);
    expect(deck).toHaveLength(MEMORY_SYMBOLS.length * 2);
    for (const symbol of MEMORY_SYMBOLS) {
      expect(deck.filter((card) => card.symbol === symbol.id)).toHaveLength(2);
    }
  });

  it("絵あわせスコアは手数が少ないほど高く、最低保証がある", () => {
    expect(calculateMemoryScore(6, 15)).toBeGreaterThan(calculateMemoryScore(12, 15));
    expect(calculateMemoryScore(99, 999)).toBeGreaterThanOrEqual(40);
  });

  it("もぐらたたきスコアはきんのもぐらとコンボを反映する", () => {
    expect(scoreForMoleHit("normal", 1)).toBe(10);
    expect(scoreForMoleHit("normal", 3)).toBe(14);
    expect(scoreForMoleHit("golden", 1)).toBe(30);
  });

  it("ひかりのじゅんばんは次のステップを0〜3で追加する", () => {
    const seq = nextSequenceStep([0, 2], () => 0.75);
    expect(seq).toEqual([0, 2, 3]);
  });

  it("ほしぞらキャッチの得点は負にならない", () => {
    expect(scoreForCatchItem("star")).toBe(10);
    expect(scoreForCatchItem("gold-star")).toBe(30);
    expect(scoreForCatchItem("acorn")).toBe(0);
  });
});
