import type { FractionQuestion } from "./fractionContent";

export type FractionAnswerState = {
  solved: boolean;
  revealed: boolean;
  mistakes: number;
  usedGuide: boolean;
};

export type FractionAttemptInput = {
  answer: string;
  correct: boolean;
  mistakes: number;
  usedGuide: boolean;
  firstTryCorrect: boolean;
};

export function createFractionAnswerState(): FractionAnswerState {
  return { solved: false, revealed: false, mistakes: 0, usedGuide: false };
}

export function isCorrectFractionAnswer(question: FractionQuestion, answer: string): boolean {
  return answer === question.answer;
}

export function toFractionAttemptInput(
  state: FractionAnswerState,
  question: FractionQuestion,
  answer: string,
): FractionAttemptInput {
  const correct = isCorrectFractionAnswer(question, answer);
  const mistakes = correct ? 0 : 1;
  return {
    answer,
    correct,
    mistakes,
    usedGuide: false,
    firstTryCorrect: correct && state.mistakes === 0 && !state.usedGuide,
  };
}

export function toFractionRevealAttemptInput(): FractionAttemptInput {
  return {
    answer: "",
    correct: false,
    mistakes: 1,
    usedGuide: true,
    firstTryCorrect: false,
  };
}

export function submitFractionAnswer(
  state: FractionAnswerState,
  question: FractionQuestion,
  answer: string,
): FractionAnswerState {
  const correct = isCorrectFractionAnswer(question, answer);
  if (correct) return { ...state, solved: true, revealed: false };
  return { ...state, mistakes: state.mistakes + 1 };
}

export function revealFractionAnswer(state: FractionAnswerState): FractionAnswerState {
  return { ...state, revealed: true, mistakes: state.mistakes + 1, usedGuide: true };
}

export function hideFractionAnswer(state: FractionAnswerState): FractionAnswerState {
  return { ...state, revealed: false };
}
