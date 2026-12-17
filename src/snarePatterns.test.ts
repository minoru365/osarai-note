import { describe, expect, it } from "vitest";
import {
  SNARE_CATEGORIES,
  SNARE_PATTERNS,
  TIME_SIGNATURE_META,
  evaluateSnareRank,
  getEffectiveBars,
  judgeSnareHit,
  resolvePatternNotes,
  stepDurationMs,
} from "./snarePatterns";

describe("snarePatterns", () => {
  it("全パターンが一意ID・4小節・拍子どおりの正確な小節長を持つ", () => {
    expect(SNARE_PATTERNS.length).toBeGreaterThanOrEqual(14);
    const ids = new Set<string>();
    const coveredCategories = new Set<string>();

    for (const pattern of SNARE_PATTERNS) {
      expect(ids.has(pattern.id)).toBe(false);
      ids.add(pattern.id);
      coveredCategories.add(pattern.category);
      expect(pattern.bars.length).toBe(4);

      const meta = TIME_SIGNATURE_META[pattern.timeSignature];
      for (const bar of pattern.bars) {
        const totalSteps = bar.reduce((sum, item) => sum + item.duration, 0);
        expect(totalSteps).toBe(meta.stepsPerBar);
        for (const item of bar) {
          if (item.kind === "note") {
            expect(["L", "R"]).toContain(item.hand);
          }
        }
      }

      const resolved = resolvePatternNotes(pattern);
      expect(resolved.length).toBeGreaterThan(0);
    }

    for (const category of SNARE_CATEGORIES) {
      expect(coveredCategories.has(category)).toBe(true);
    }
  });

  it("手順反転スイッチが両手パターンのR/Lだけを入れ替え、片手パターンは変えない", () => {
    const rightOnly = SNARE_PATTERNS.find((p) => p.id === "basic-right-hand")!;
    const bothAlt = SNARE_PATTERNS.find((p) => p.id === "basic-both-alt")!;

    const rightFlipped = resolvePatternNotes(rightOnly, true);
    expect(rightFlipped.every((n) => n.hand === "R")).toBe(true);

    const normalBoth = resolvePatternNotes(bothAlt, false);
    const flippedBoth = resolvePatternNotes(bothAlt, true);
    expect(flippedBoth.length).toBe(normalBoth.length);
    for (let i = 0; i < normalBoth.length; i += 1) {
      expect(flippedBoth[i].hand).toBe(normalBoth[i].hand === "R" ? "L" : "R");
    }
    expect(getEffectiveBars(bothAlt, true).length).toBe(4);
  });

  it("judgeSnareHitがタイミングと手順を正しく判定する", () => {
    expect(judgeSnareHit(40, "R", "R")).toBe("perfect");
    expect(judgeSnareHit(-160, "L", "L")).toBe("good");
    expect(judgeSnareHit(50, "R", "L")).toBe("wrong-hand");
    expect(judgeSnareHit(300, "R", "R")).toBe("miss");
  });

  it("拍子ごとのBPMから16分音符の長さを計算する", () => {
    expect(stepDurationMs(120, "4/4")).toBe(125);
    expect(stepDurationMs(60, "2/4")).toBe(250);
    expect(stepDurationMs(120, "3/4")).toBe(125);
    expect(stepDurationMs(60, "2/2")).toBe(125);
    expect(stepDurationMs(120, "6/8")).toBe(250);
  });

  it("evaluateSnareRankが達成率に応じてランクを返す", () => {
    expect(evaluateSnareRank(18, 2, 20)).toBe("perfect");
    expect(evaluateSnareRank(10, 6, 20)).toBe("great");
    expect(evaluateSnareRank(5, 5, 20)).toBe("good");
  });
});
