import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FractionQuestion } from "./fractionContent";
import { selectFractionQuestions, startNextFractionBatch } from "./fractionSession";
import { StudyStorage } from "./storage/indexedDb";

function makeQuestion(id: string, grade: 3 | 4, questionType: FractionQuestion["questionType"]): FractionQuestion {
  return {
    id,
    subject: "fractions",
    mode: "quiz",
    grade,
    questionType,
    prompt: "テスト問題",
    visual: { kind: "single", fraction: { numerator: 1, denominator: 2 } },
    choices: [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
    ],
    answer: "a",
    explanation: "説明",
  };
}

describe("fractionSession", () => {
  let factory: IDBFactory;
  let storage: StudyStorage;

  beforeEach(() => {
    factory = new IDBFactory();
    storage = new StudyStorage(factory, "study-support-fractions-test");
  });

  afterEach(() => {
    storage.close();
  });

  it("選択中の学年だけで問題を選び、苦手問題を優先して含める", () => {
    const questions = [
      ...Array.from({ length: 12 }, (_, i) => makeQuestion(`g3-${i}`, 3, i % 2 === 0 ? "diagram" : "arithmetic")),
      ...Array.from({ length: 12 }, (_, i) => makeQuestion(`g4-${i}`, 4, i % 2 === 0 ? "convert" : "classify")),
    ];

    const g3Only = selectFractionQuestions(questions, { grades: [3], seed: "s1" });
    expect(g3Only).toHaveLength(10);
    expect(g3Only.every((q) => q.grade === 3)).toBe(true);

    const withWeak = selectFractionQuestions(questions, {
      grades: [4],
      seed: "s2",
      attempts: [{
        id: "att-1",
        sessionId: "2026-12-07:fractions:quiz:1",
        sessionItemId: "item-1",
        questionId: "g4-11",
        subject: "fractions",
        mode: "quiz",
        answer: "b",
        correct: false,
        mistakes: 1,
        usedGuide: false,
        answeredAt: "2026-12-07T01:00:00.000Z",
        firstTryCorrect: false,
      }],
    });
    expect(withWeak.some((q) => q.id === "g4-11")).toBe(true);
  });

  it("分数のセッション開始・正解保存で1ポイント加算され、誤答では加算されない", async () => {
    const questions = Array.from({ length: 12 }, (_, i) => makeQuestion(`g3-${i}`, 3, "diagram"));
    const session = await startNextFractionBatch(storage, questions, "2026-12-07", new Date("2026-12-07T02:00:00.000Z"), "seed");
    expect(session).not.toBeNull();
    expect(session!.items).toHaveLength(10);

    const firstItem = session!.items[0];
    await storage.recordFractionSessionAttempt({
      id: "frac-wrong",
      sessionId: session!.id,
      sessionItemId: firstItem.id,
      questionId: firstItem.questionId,
      subject: "fractions",
      mode: "quiz",
      answer: "b",
      correct: false,
      mistakes: 1,
      usedGuide: false,
      answeredAt: "2026-12-07T02:01:00.000Z",
      firstTryCorrect: false,
    });
    expect((await storage.getMotivationState()).pointsBalance).toBe(0);

    await storage.recordFractionSessionAttempt({
      id: "frac-right",
      sessionId: session!.id,
      sessionItemId: firstItem.id,
      questionId: firstItem.questionId,
      subject: "fractions",
      mode: "quiz",
      answer: "a",
      correct: true,
      mistakes: 0,
      usedGuide: false,
      answeredAt: "2026-12-07T02:02:00.000Z",
      firstTryCorrect: false,
    });
    expect((await storage.getMotivationState()).pointsBalance).toBe(1);

    const updated = await storage.getDailySession(session!.id);
    expect(updated?.currentIndex).toBe(1);
    expect(updated?.items[0].status).toBe("completed");
  });
});
