import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createId } from "./id";
import { getLocalDate } from "./dailySession";
import {
  FRACTION_TYPE_LABELS,
  type FractionChoice,
  type FractionQuestion,
} from "./fractionContent";
import {
  createFractionAnswerState,
  hideFractionAnswer,
  revealFractionAnswer,
  submitFractionAnswer,
  toFractionAttemptInput,
  toFractionRevealAttemptInput,
  type FractionAttemptInput,
} from "./fractionQuizModel";
import { startNextFractionBatch, summarizeFractionSession } from "./fractionSession";
import { FractionText, FractionVisualView } from "./FractionVisual";
import { studyStorage } from "./storage/indexedDb";
import { isFractionSession, type DailyFractionSession } from "./storage/schema";

type Props = {
  questions: FractionQuestion[];
  onHome: () => void;
};

function ChoiceContent({ choice }: { choice: FractionChoice }) {
  if (choice.fraction) return <FractionText value={choice.fraction} />;
  return <span>{choice.label ?? choice.value}</span>;
}

export function FractionPractice({ questions, onHome }: Props) {
  const [session, setSession] = useState<DailyFractionSession | null>(null);
  const [answerState, setAnswerState] = useState(createFractionAnswerState);
  const [answeredQuestion, setAnsweredQuestion] = useState<FractionQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [wrongChoice, setWrongChoice] = useState<string | null>(null);
  const startedRef = useRef(false);

  const questionMap = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );

  const start = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await startNextFractionBatch(studyStorage, questions, getLocalDate());
      if (!next) {
        setError("出せる問題がありません。ホームで3年生または4年生を選んでね。");
      }
      setSession(next);
      setAnswerState(createFractionAnswerState());
      setAnsweredQuestion(null);
      setFeedback("");
      setWrongChoice(null);
    } catch {
      setError("分数の問題を準備できませんでした");
    } finally {
      setLoading(false);
    }
  }, [questions]);

  useEffect(() => {
    if (startedRef.current || questions.length === 0) return;
    startedRef.current = true;
    void start();
  }, [questions.length, start]);

  const item = session?.items[session.currentIndex];
  const pendingQuestion = item ? questionMap.get(item.questionId) : undefined;
  const question = answerState.solved ? answeredQuestion ?? pendingQuestion : pendingQuestion;
  const complete = Boolean(session?.completedAt) && !answerState.solved;
  const answeredIndex = Math.max(0, (session?.currentIndex ?? 0) - (answerState.solved ? 1 : 0));
  const summary = session ? summarizeFractionSession(session) : null;
  const totalCount = session?.items.length ?? 0;
  const progressPercent = totalCount === 0
    ? 0
    : complete
      ? 100
      : Math.round(((session?.currentIndex ?? 0) / totalCount) * 100);

  const persist = async (input: FractionAttemptInput) => {
    if (!session || !item) throw new Error("問題がありません");
    await studyStorage.recordFractionSessionAttempt({
      id: createId(),
      sessionId: session.id,
      sessionItemId: item.id,
      questionId: item.questionId,
      subject: "fractions",
      mode: "quiz",
      answeredAt: new Date().toISOString(),
      ...input,
    });
    const updated = await studyStorage.getDailySession(session.id);
    if (!updated || !isFractionSession(updated)) throw new Error("進み具合を読み込めませんでした");
    setSession(updated);
  };

  const handleChoose = async (choiceValue: string) => {
    if (!question || saving || answerState.solved || answerState.revealed) return;
    setSaving(true);
    try {
      const input = toFractionAttemptInput(answerState, question, choiceValue);
      await persist(input);
      if (input.correct) {
        setAnsweredQuestion(question);
        setWrongChoice(null);
        setFeedback("せいかい！");
      } else {
        setWrongChoice(choiceValue);
        setFeedback("おしい。もう一度やってみよう。");
      }
      setAnswerState((current) => submitFractionAnswer(current, question, choiceValue));
    } catch {
      setFeedback("保存できませんでした。もう一度えらんでね。");
    } finally {
      setSaving(false);
    }
  };

  const handleReveal = async () => {
    if (!question || saving || answerState.solved || answerState.revealed) return;
    setSaving(true);
    try {
      await persist(toFractionRevealAttemptInput());
      setAnswerState((current) => revealFractionAnswer(current));
      setWrongChoice(null);
      setFeedback("");
    } catch {
      setFeedback("保存できませんでした。もう一度おしてね。");
    } finally {
      setSaving(false);
    }
  };

  const handleHideAnswer = () => {
    setAnswerState((current) => hideFractionAnswer(current));
    setFeedback("答えをかくしたよ。自分でえらんでみよう！");
  };

  const handleNext = () => {
    setAnswerState(createFractionAnswerState());
    setAnsweredQuestion(null);
    setFeedback("");
    setWrongChoice(null);
  };

  const header = (
    <header className="topbar practice-topbar">
      <button className="brand brand-button" type="button" onClick={onHome}>
        <span className="brand-mark">学</span><span>おさらいノート</span>
      </button>
      <div className="spike-label">分数</div>
      <div className="practice-header-end">
        <div className="practice-progress" aria-label={`進み具合 ${progressPercent}%`}>
          <span className="practice-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
        <button className="compact-header-button" type="button" onClick={onHome}>ホーム</button>
      </div>
    </header>
  );

  if (complete && summary) {
    return (
      <div className="app-shell">
        {header}
        <main className="content-loading practice-complete">
          <strong>分数の学習、おつかれさま！</strong>
          <span>{totalCount}問できました</span>
          <div className="completion-summary">
            <span>一回で正解<strong>{summary.firstTryCorrect}</strong></span>
            <span>やり直して正解<strong>{summary.correctedAfterMistake}</strong></span>
            <span>分からない<strong>{summary.unknown}</strong></span>
          </div>
          <button className="start-button" type="button" onClick={() => void start()}>もう10問</button>
          <button type="button" onClick={onHome}>ホームへ</button>
        </main>
      </div>
    );
  }

  if (loading || error || !question) {
    return (
      <div className="app-shell">
        {header}
        <main className="content-loading" role="status">
          <strong>{error || "分数の問題を準備しています…"}</strong>
          {error && <button type="button" onClick={onHome}>ホームへ</button>}
        </main>
      </div>
    );
  }

  const answerChoice = question.choices.find((choice) => choice.value === question.answer);
  const locked = answerState.solved || answerState.revealed;
  const isThreeChoices = question.choices.length === 3;

  return (
    <div className="app-shell fraction-shell">
      {header}
      <main className="fraction-workspace">
        <section className="fraction-question-card">
          <div>
            <p className="eyebrow">分数・{FRACTION_TYPE_LABELS[question.questionType]}</p>
            <h1 className="fraction-prompt">{question.prompt}</h1>
          </div>

          <FractionVisualView visual={question.visual} />

          {answerState.revealed && answerChoice && (
            <div className="fraction-reveal" role="status">
              <div className="fraction-reveal-answer">
                <span>こたえ：</span>
                <strong><ChoiceContent choice={answerChoice} /></strong>
              </div>
              <p>{question.explanation}</p>
            </div>
          )}

          {answerState.solved && (
            <div className="fraction-solved" role="status">
              <strong>せいかい！</strong>
              <p>{question.explanation}</p>
            </div>
          )}

          {!answerState.solved && !answerState.revealed && feedback && (
            <p className="fraction-feedback" role="status" aria-live="polite">{feedback}</p>
          )}

          <p className="writing-question-progress">● {Math.min(answeredIndex + 1, totalCount)} / {totalCount}問</p>
        </section>

        <section className={`fraction-answer-card ${locked ? "answer-locked" : ""}`}>
          <div
            className={`fraction-choices ${isThreeChoices ? "fraction-choices-3" : ""}`}
            role="group"
            aria-label="答えの選択肢"
          >
            {question.choices.map((choice) => {
              const isCorrectChoice = answerState.solved && choice.value === question.answer;
              const isWrong = !answerState.solved && wrongChoice === choice.value;
              return (
                <button
                  key={choice.value}
                  type="button"
                  className={`fraction-choice-btn ${isCorrectChoice ? "is-correct" : ""} ${isWrong ? "is-wrong" : ""}`}
                  disabled={saving || locked}
                  onClick={() => void handleChoose(choice.value)}
                >
                  <ChoiceContent choice={choice} />
                </button>
              );
            })}
          </div>

          <div className="fraction-actions">
            {!answerState.solved && !answerState.revealed && (
              <button
                type="button"
                className="fraction-unknown-btn"
                disabled={saving}
                onClick={() => void handleReveal()}
              >
                分からない
              </button>
            )}
            {answerState.revealed && (
              <button
                type="button"
                className="fraction-primary-btn"
                onClick={handleHideAnswer}
              >
                答えをかくして もういちど
              </button>
            )}
            {answerState.solved && (
              <button
                type="button"
                className="fraction-primary-btn"
                onClick={handleNext}
              >
                {session?.completedAt ? "結果を見る" : "次へ"}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
