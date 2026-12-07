import { useEffect, useState } from "react";
import { getLocalDate } from "./dailySession";
import {
  DAILY_CENTURY_BONUS_POINTS,
  DAILY_CENTURY_TARGET,
  getDailyMilestone,
} from "./motivation";
import { PetWidget } from "./PetWidget";
import { studyStorage } from "./storage/indexedDb";
import { SELECTABLE_GRADES, type SelectableGrade } from "./storage/schema";

type Props = {
  questionCount: number;
  readingQuestionCount: number;
  writingQuestionCount: number;
  contentError: string;
  onStartKanji: () => void;
  onOpenFreePractice: () => void;
  onOpenKanjiSettings: () => void;
  onOpenAchievements: () => void;
  onOpenMiniGames: () => void;
  unitQuestionCount: number;
  onStartUnits: () => void;
  fractionQuestionCount: number;
  onStartFractions: () => void;
  japanMapQuestionCount: number;
  onStartJapanMap: () => void;
  onStartSnare: () => void;
};

type Subject = {
  icon: string;
  name: string;
  note: string;
  ready: boolean;
  hint: string;
  start?: () => void;
  /** Secondary action shown inside the card, e.g. picking a kanji to practise. */
  sub?: { label: string; onClick: () => void };
};

type TodayProgress = { reading: number; writing: number; units: number; fractions: number; japanMap: number };

function countCompleted(sessions: { items: { status: string }[] }[]): number {
  return sessions.reduce(
    (total, session) => total + session.items.filter((item) => item.status === "completed").length,
    0,
  );
}

export function Home({ questionCount, readingQuestionCount, writingQuestionCount, contentError, onStartKanji, onOpenFreePractice, onOpenKanjiSettings, onOpenAchievements, onOpenMiniGames, unitQuestionCount, onStartUnits, fractionQuestionCount, onStartFractions, japanMapQuestionCount, onStartJapanMap, onStartSnare }: Props) {
  const [grades, setGrades] = useState<SelectableGrade[] | null>(null);
  const gradeChosen = grades !== null && grades.length > 0;
  const canStart = questionCount > 0 && !contentError && gradeChosen;
  const canStartUnits = unitQuestionCount > 0 && !contentError && gradeChosen;
  const canStartFractions = fractionQuestionCount > 0 && !contentError && gradeChosen;
  const canStartJapanMap = japanMapQuestionCount > 0 && !contentError && gradeChosen && (grades ?? []).includes(4);
  const [today, setToday] = useState<TodayProgress>({ reading: 0, writing: 0, units: 0, fractions: 0, japanMap: 0 });
  const [centuryBonusClaimed, setCenturyBonusClaimed] = useState(false);
  const [claimingBonus, setClaimingBonus] = useState(false);
  const [petRefreshKey, setPetRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    void studyStorage.getGradeSettings()
      .then((settings) => { if (active) setGrades(settings.grades); })
      .catch(() => { if (active) setGrades([...SELECTABLE_GRADES]); });
    return () => { active = false; };
  }, []);

  // Shared by every subject (ADR-0009), so it is saved rather than kept per screen.
  const toggleGrade = (grade: SelectableGrade) => {
    const next = (grades ?? []).includes(grade)
      ? (grades ?? []).filter((item) => item !== grade)
      : [...(grades ?? []), grade].sort();
    setGrades(next);
    void studyStorage.saveGradeSettings({ id: "grades", grades: next, updatedAt: new Date().toISOString() });
  };

  useEffect(() => {
    let active = true;
    const localDate = getLocalDate();
    void Promise.all([
      studyStorage.listDailySessions(localDate, "kanji"),
      studyStorage.listDailySessions(localDate, "units"),
      studyStorage.listDailySessions(localDate, "fractions"),
      studyStorage.listDailySessions(localDate, "japan-map"),
      studyStorage.hasClaimedDailyBonus(localDate),
    ]).then(([kanjiSessions, unitSessions, fractionSessions, japanMapSessions, claimed]) => {
      if (!active) return;
      setToday({
        reading: countCompleted(kanjiSessions.filter((session) => session.mode === "reading")),
        writing: countCompleted(kanjiSessions.filter((session) => session.mode === "writing")),
        units: countCompleted(unitSessions),
        fractions: countCompleted(fractionSessions),
        japanMap: countCompleted(japanMapSessions),
      });
      setCenturyBonusClaimed(claimed);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [readingQuestionCount, writingQuestionCount, unitQuestionCount, fractionQuestionCount, japanMapQuestionCount]);

  const todayTotal = today.reading + today.writing + today.units + today.fractions + today.japanMap;
  const dailyMilestone = getDailyMilestone(todayTotal);

  const handleClaimCenturyBonus = async () => {
    if (claimingBonus || centuryBonusClaimed || !dailyMilestone.reachedCentury) return;
    setClaimingBonus(true);
    try {
      await studyStorage.claimDailyCenturyBonus(
        getLocalDate(),
        DAILY_CENTURY_BONUS_POINTS,
        new Date().toISOString(),
      );
      setCenturyBonusClaimed(true);
      setPetRefreshKey((current) => current + 1);
    } catch {
      // Ignore transient error; user can retry.
    } finally {
      setClaimingBonus(false);
    }
  };

  const subjects: Subject[] = [
    {
      icon: "字", name: "漢字", note: "3・4年生", ready: canStart,
      hint: "読み・書きを練習", start: onStartKanji,
      sub: { label: "選んで練習", onClick: onOpenFreePractice },
    },
    {
      icon: "単", name: "単位", note: "準備中", ready: canStartUnits,
      hint: "長さ・重さ・かさ・時間・面積", start: onStartUnits,
    },
    {
      icon: "分", name: "分数", note: "3・4年生", ready: canStartFractions,
      hint: "図・数直線・変換・計算", start: onStartFractions,
    },
    { icon: "地", name: "日本地図", note: "4年生", ready: canStartJapanMap, hint: "場所・県名・地方・形", start: onStartJapanMap },
    { icon: "鼓", name: "スネアドラム", note: "リズム練習", ready: true, hint: "リズム・手順・メトロノーム", start: onStartSnare },
    { icon: "理", name: "理科", note: "準備中", ready: false, hint: "" },
  ];

  return (
    <div className="app-shell home-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">学</span><span>おさらいノート</span></div>
        <span aria-hidden="true" />
        <div className="header-nav">
          <button className="header-action" type="button" onClick={onOpenAchievements}>がんばり記録</button>
          <button className="header-action" type="button" onClick={onOpenKanjiSettings}>保護者設定</button>
        </div>
      </header>

      <main className="home-workspace">
        <section className="today-card">
          <div className="today-copy">
            <p className="eyebrow">今日の学習</p>
            <h1>今日のおさらいを<br />はじめよう</h1>
            <p>教科をえらぶと、10問はじまります。</p>
            <div className="today-progress" aria-label="今日の学習の進み具合">
              <div><span>読み</span><strong>{today.reading}問</strong></div>
              <div><span>書き</span><strong>{today.writing}問</strong></div>
              {unitQuestionCount > 0 && <div><span>たんい</span><strong>{today.units}問</strong></div>}
              {fractionQuestionCount > 0 && <div><span>分数</span><strong>{today.fractions}問</strong></div>}
              {japanMapQuestionCount > 0 && <div><span>地図</span><strong>{today.japanMap}問</strong></div>}
            </div>
            <div className={`daily-milestone ${dailyMilestone.reachedCentury ? "daily-milestone-century" : ""}`} aria-label="今日の目標">
              <div className="daily-milestone-heading">
                <span>きょうの目標</span>
                <strong>{todayTotal} / {DAILY_CENTURY_TARGET}問</strong>
              </div>
              <i aria-hidden="true"><b style={{ width: `${dailyMilestone.progress}%` }} /></i>
              <small>{dailyMilestone.reachedCentury
                ? `${DAILY_CENTURY_TARGET}問たっせい！ きょうのチャンピオン！`
                : `あと${dailyMilestone.remaining}問で ${dailyMilestone.next}問だよ（${DAILY_CENTURY_TARGET}問で＋${DAILY_CENTURY_BONUS_POINTS}ポイント！）`}</small>
              {dailyMilestone.reachedCentury && (
                centuryBonusClaimed ? (
                  <p className="daily-bonus-claimed" role="status">
                    100問ボーナス（＋{DAILY_CENTURY_BONUS_POINTS}ポイント）うけとりずみ！
                  </p>
                ) : (
                  <button
                    type="button"
                    className="daily-bonus-btn"
                    disabled={claimingBonus}
                    onClick={() => void handleClaimCenturyBonus()}
                  >
                    100問ボーナス（＋{DAILY_CENTURY_BONUS_POINTS}ポイント）をもらう！
                  </button>
                )
              )}
            </div>
            <div className="grade-choice home-grade-choice" role="group" aria-label="学年（複数選べます）">
              {SELECTABLE_GRADES.map((grade) => (
                <label className={(grades ?? []).includes(grade) ? "selected" : ""} key={grade}>
                  <input
                    type="checkbox"
                    checked={(grades ?? []).includes(grade)}
                    onChange={() => toggleGrade(grade)}
                  />
                  <span>{grade}年生</span>
                </label>
              ))}
              {grades !== null && grades.length === 0 && <small className="grade-warning">学年を選んでね</small>}
            </div>
            {contentError && <small className="home-error">{contentError}</small>}
          </div>
        </section>

        <section className="home-section">
          <div className="section-heading">
            <div><p className="eyebrow">教科から練習</p><h2>何を復習する？</h2></div>
          </div>
          <div className="subject-grid">
            {subjects.map((subject) => (
              <div className={`subject-card ${subject.ready ? "ready" : ""}`} key={subject.name}>
                <button
                  className="subject-main"
                  type="button"
                  disabled={!subject.ready}
                  onClick={subject.start}
                >
                  <span className="subject-icon">{subject.icon}</span>
                  <strong>{subject.name}</strong>
                  <small>{subject.ready ? subject.hint : subject.note}</small>
                </button>
                {subject.sub && subject.ready && (
                  <button className="subject-sub" type="button" onClick={subject.sub.onClick}>
                    {subject.sub.label}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <PetWidget onOpenMiniGames={onOpenMiniGames} refreshKey={petRefreshKey} />
      </main>
    </div>
  );
}
