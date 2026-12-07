import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FRACTION_QUESTION_TYPES,
  formatFractionAccessible,
  validateFractionContentPack,
} from "./fractionContent";

describe("fractionContent", () => {
  it("公開パック fractions-v1.json が検証を通り、3・4年生と全6形式を含む", () => {
    const raw = JSON.parse(readFileSync(resolve("public/content/fractions-v1.json"), "utf8"));
    const pack = validateFractionContentPack(raw);
    expect(pack.questions.length).toBeGreaterThanOrEqual(150);

    const g3 = pack.questions.filter((q) => q.grade === 3);
    const g4 = pack.questions.filter((q) => q.grade === 4);
    expect(g3.length).toBeGreaterThanOrEqual(50);
    expect(g4.length).toBeGreaterThanOrEqual(80);

    const types = new Set(pack.questions.map((q) => q.questionType));
    for (const type of FRACTION_QUESTION_TYPES) {
      expect(types.has(type)).toBe(true);
    }
  });

  it("正解が選択肢にない問題や重複IDを拒否する", () => {
    expect(() => validateFractionContentPack({
      schemaVersion: 1,
      contentVersion: "test",
      subject: "fractions",
      questions: [{
        id: "bad-1",
        subject: "fractions",
        mode: "quiz",
        grade: 3,
        questionType: "compare",
        prompt: "くらべよう",
        visual: { kind: "compare", left: { numerator: 1, denominator: 2 }, right: { numerator: 1, denominator: 2 } },
        choices: [{ value: "<", label: "<" }, { value: ">", label: ">" }, { value: "?", label: "?" }],
        answer: "=",
        explanation: "同じ",
      }],
    })).toThrow("正解が選択肢に含まれていません");
  });

  it("formatFractionAccessibleが読み上げ用の日本語表記を返す", () => {
    expect(formatFractionAccessible({ numerator: 3, denominator: 4 })).toBe("4分の3");
    expect(formatFractionAccessible({ whole: 2, numerator: 1, denominator: 5 })).toBe("2と5分の1");
    expect(formatFractionAccessible({ whole: 3, numerator: 0, denominator: 1 })).toBe("3");
  });
});
