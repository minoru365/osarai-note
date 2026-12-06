import { useState } from "react";
import {
  isCorrectParentQuizAnswer,
  pickParentQuiz,
  type PresentedParentQuiz,
} from "./parentGateQuiz";

type Props = {
  onUnlock: () => void;
  onBack: () => void;
  initialQuiz?: PresentedParentQuiz;
};

export function ParentGate({ onUnlock, onBack, initialQuiz }: Props) {
  const [quiz, setQuiz] = useState<PresentedParentQuiz>(() => initialQuiz ?? pickParentQuiz());
  const [feedback, setFeedback] = useState<string>("");

  const handleChoose = (choice: string) => {
    if (isCorrectParentQuizAnswer(quiz, choice)) {
      onUnlock();
      return;
    }
    setFeedback("ちがうみたいです。別の問題でためしてね。");
    setQuiz(pickParentQuiz(quiz.id));
  };

  const handleChangeQuestion = () => {
    setFeedback("");
    setQuiz(pickParentQuiz(quiz.id));
  };

  return (
    <div className="app-shell parent-gate-shell">
      <header className="topbar">
        <button className="brand brand-button" type="button" onClick={onBack}>
          <span className="brand-mark">学</span><span>おさらいノート</span>
        </button>
        <div className="spike-label">保護者確認</div>
        <div className="header-nav">
          <button className="header-action" type="button" onClick={onBack}>ホームへ戻る</button>
        </div>
      </header>

      <main className="parent-gate-workspace">
        <section className="parent-gate-card" aria-labelledby="parent-gate-heading">
          <p className="eyebrow">保護者確認</p>
          <h1 id="parent-gate-heading">おとなのひとに かくにんしてもらってね</h1>
          <p className="parent-gate-note">クイズに正解すると、保護者設定がひらきます。</p>

          <div className="parent-gate-question">
            <span className="parent-gate-category">{quiz.category}</span>
            <p className="parent-gate-prompt">{quiz.prompt}</p>
          </div>

          <div className="parent-gate-choices" role="group" aria-label="選択肢">
            {quiz.choices.map((choice) => (
              <button
                key={choice}
                type="button"
                className="parent-gate-choice"
                onClick={() => handleChoose(choice)}
              >
                {choice}
              </button>
            ))}
          </div>

          {feedback && (
            <p className="parent-gate-feedback" role="status" aria-live="polite">
              {feedback}
            </p>
          )}

          <div className="parent-gate-footer">
            <button type="button" className="parent-gate-skip" onClick={handleChangeQuestion}>
              別の問題にする
            </button>
            <button type="button" className="parent-gate-cancel" onClick={onBack}>
              もどる
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
