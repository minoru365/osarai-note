import { describe, expect, it } from "vitest";
import { SNARE_PATTERNS, judgeSnareHit, stepDurationMs } from "./snarePatterns";

describe("snarePatterns", () => {
  it("全パターンが一意IDと有効な0〜15ステップ音符を持つ", () => {
    expect(SNARE_PATTERNS.length).toBeGreaterThanOrEqual(7);
    const ids = new Set<string>();
    for (const pattern of SNARE_PATTERNS) {
      expect(ids.has(pattern.id)).toBe(false);
      ids.add(pattern.id);
      expect(pattern.notes.length).toBeGreaterThan(0);
      for (const note of pattern.notes) {
        expect(note.step).toBeGreaterThanOrEqual(0);
        expect(note.step).toBeLessThanOrEqual(15);
        expect(["L", "R"]).toContain(note.hand);
      }
    }
  });

  it("judgeSnareHitがタイミングと手順を正しく判定する", () => {
    expect(judgeSnareHit(40, "R", "R")).toBe("perfect");
    expect(judgeSnareHit(-160, "L", "L")).toBe("good");
    expect(judgeSnareHit(50, "R", "L")).toBe("wrong-hand");
    expect(judgeSnareHit(300, "R", "R")).toBe("miss");
  });

  it("BPMから16分音符の長さを計算する", () => {
    expect(stepDurationMs(120)).toBe(125);
    expect(stepDurationMs(60)).toBe(250);
  });
});
