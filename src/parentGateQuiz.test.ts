import { describe, expect, it } from "vitest";
import {
  PARENT_QUIZ_BANK,
  isCorrectParentQuizAnswer,
  pickParentQuiz,
} from "./parentGateQuiz";

describe("parentGateQuiz", () => {
  it("問題バンクの全問が4択・一意ID・正解一致を満たす", () => {
    expect(PARENT_QUIZ_BANK.length).toBeGreaterThanOrEqual(20);
    const ids = new Set<string>();
    for (const q of PARENT_QUIZ_BANK) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.answer);
    }
  });

  it("pickParentQuizは除外したIDと別の問題を選び、選択肢を保持する", () => {
    const first = PARENT_QUIZ_BANK[0];
    const picked = pickParentQuiz(first.id, () => 0);
    expect(picked.id).not.toBe(first.id);
    expect(picked.choices).toHaveLength(4);
    expect(picked.choices).toContain(picked.answer);
  });

  it("正誤判定が正解選択肢のみtrueを返す", () => {
    const quiz = pickParentQuiz(undefined, () => 0.2);
    expect(isCorrectParentQuizAnswer(quiz, quiz.answer)).toBe(true);
    const wrong = quiz.choices.find((choice) => choice !== quiz.answer)!;
    expect(isCorrectParentQuizAnswer(quiz, wrong)).toBe(false);
  });
});
