import { describe, expect, it } from "vitest";
import type { FractionQuestion } from "./fractionContent";
import {
  createFractionAnswerState,
  hideFractionAnswer,
  revealFractionAnswer,
  submitFractionAnswer,
  toFractionAttemptInput,
  toFractionRevealAttemptInput,
} from "./fractionQuizModel";

const sampleQuestion: FractionQuestion = {
  id: "frac-sample",
  subject: "fractions",
  mode: "quiz",
  grade: 3,
  questionType: "compare",
  prompt: "□にはいる記号をえらぼう。",
  visual: {
    kind: "compare",
    left: { numerator: 2, denominator: 5 },
    right: { numerator: 4, denominator: 5 },
  },
  choices: [
    { value: "<", label: "<" },
    { value: "=", label: "=" },
    { value: ">", label: ">" },
  ],
  answer: "<",
  explanation: "5分の2 < 5分の4 です。",
};

describe("fractionQuizModel", () => {
  it("初回正解はfirstTryCorrect=trueで完了する", () => {
    const state = createFractionAnswerState();
    const input = toFractionAttemptInput(state, sampleQuestion, "<");
    expect(input).toEqual({
      answer: "<",
      correct: true,
      mistakes: 0,
      usedGuide: false,
      firstTryCorrect: true,
    });
    const next = submitFractionAnswer(state, sampleQuestion, "<");
    expect(next.solved).toBe(true);
  });

  it("誤答→正解、分からない→答えをかくす→正解の流れを追跡する", () => {
    let state = createFractionAnswerState();
    const wrongInput = toFractionAttemptInput(state, sampleQuestion, ">");
    expect(wrongInput.correct).toBe(false);
    expect(wrongInput.firstTryCorrect).toBe(false);
    state = submitFractionAnswer(state, sampleQuestion, ">");
    expect(state.mistakes).toBe(1);
    expect(state.solved).toBe(false);

    const revealInput = toFractionRevealAttemptInput();
    expect(revealInput.usedGuide).toBe(true);
    state = revealFractionAnswer(state);
    expect(state.revealed).toBe(true);
    expect(state.usedGuide).toBe(true);

    state = hideFractionAnswer(state);
    expect(state.revealed).toBe(false);

    const finalInput = toFractionAttemptInput(state, sampleQuestion, "<");
    expect(finalInput.correct).toBe(true);
    expect(finalInput.firstTryCorrect).toBe(false);
    state = submitFractionAnswer(state, sampleQuestion, "<");
    expect(state.solved).toBe(true);
  });
});
