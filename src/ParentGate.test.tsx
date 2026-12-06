// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ParentGate } from "./ParentGate";
import type { PresentedParentQuiz } from "./parentGateQuiz";

const sampleQuiz: PresentedParentQuiz = {
  id: "math-neg-mul",
  category: "数学",
  prompt: "（−3）×（−4）の答えはどれ？",
  choices: ["−12", "12", "−7", "7"],
  answer: "12",
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function press(label: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  expect(button).toBeDefined();
  await act(async () => button!.click());
}

it("正解を選ぶと保護者設定が解放される", async () => {
  const onUnlock = vi.fn();
  const onBack = vi.fn();
  await act(async () => root.render(<ParentGate initialQuiz={sampleQuiz} onUnlock={onUnlock} onBack={onBack} />));

  await press("12");
  expect(onUnlock).toHaveBeenCalledTimes(1);
  expect(onBack).not.toHaveBeenCalled();
});

it("誤答すると解放されず、別の問題に切り替わる", async () => {
  const onUnlock = vi.fn();
  const onBack = vi.fn();
  await act(async () => root.render(<ParentGate initialQuiz={sampleQuiz} onUnlock={onUnlock} onBack={onBack} />));

  await press("−12");
  expect(onUnlock).not.toHaveBeenCalled();
  expect(container.textContent).toContain("ちがうみたいです");
  expect(container.querySelector(".parent-gate-prompt")?.textContent).not.toBe(sampleQuiz.prompt);
});

it("もどるボタンでホームへ戻れる", async () => {
  const onUnlock = vi.fn();
  const onBack = vi.fn();
  await act(async () => root.render(<ParentGate initialQuiz={sampleQuiz} onUnlock={onUnlock} onBack={onBack} />));

  await press("もどる");
  expect(onBack).toHaveBeenCalledTimes(1);
});
