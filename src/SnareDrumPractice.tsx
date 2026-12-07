import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SnareAudioEngine } from "./snareAudio";
import {
  SNARE_COMPLETION_POINTS,
  SNARE_PATTERNS,
  SNARE_PRACTICE_BARS,
  judgeSnareHit,
  stepDurationMs,
  type SnareHand,
  type SnarePattern,
} from "./snarePatterns";
import { studyStorage } from "./storage/indexedDb";

type Props = {
  onHome: () => void;
};

type Mode = "practice" | "free";
type RunState = "idle" | "demo" | "count-in" | "playing" | "complete";

type ExpectedHit = {
  index: number;
  timeMs: number;
  hand: SnareHand;
  accent: boolean;
  hit: boolean;
};

type PracticeSummary = {
  perfect: number;
  good: number;
  wrongHand: number;
  totalNotes: number;
  pointsAwarded: number;
};

const MIN_BPM = 55;
const MAX_BPM = 140;

export function SnareDrumPractice({ onHome }: Props) {
  const [mode, setMode] = useState<Mode>("practice");
  const [patternId, setPatternId] = useState<string>(SNARE_PATTERNS[0].id);
  const [bpm, setBpm] = useState<number>(SNARE_PATTERNS[0].defaultBpm);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [accentMode, setAccentMode] = useState(false);

  const [runState, setRunState] = useState<RunState>("idle");
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [currentBar, setCurrentBar] = useState(0);
  const [countInBeat, setCountInBeat] = useState(0);
  const [freeBeat, setFreeBeat] = useState(-1);
  const [freeMetronomeRunning, setFreeMetronomeRunning] = useState(false);

  const [judgeText, setJudgeText] = useState("「お手本をきく」か「練習スタート」をおしてね");
  const [judgeTone, setJudgeTone] = useState<"idle" | "perfect" | "good" | "warn">("idle");
  const [padFlash, setPadFlash] = useState<{ L: boolean; R: boolean }>({ L: false, R: false });
  const [summary, setSummary] = useState<PracticeSummary | null>(null);

  const audioRef = useRef<SnareAudioEngine | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const expectedHitsRef = useRef<ExpectedHit[]>([]);
  const statsRef = useRef({ perfect: 0, good: 0, wrongHand: 0 });
  const runStateRef = useRef<RunState>("idle");
  runStateRef.current = runState;

  const pattern: SnarePattern = useMemo(
    () => SNARE_PATTERNS.find((item) => item.id === patternId) ?? SNARE_PATTERNS[0],
    [patternId],
  );

  const noteByStep = useMemo(() => {
    const map = new Map<number, { hand: SnareHand; accent: boolean }>();
    for (const note of pattern.notes) {
      map.set(note.step, { hand: note.hand, accent: Boolean(note.accent) });
    }
    return map;
  }, [pattern]);

  const getAudio = () => {
    if (!audioRef.current) audioRef.current = new SnareAudioEngine();
    return audioRef.current;
  };

  const stopAll = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setRunState("idle");
    setActiveStep(-1);
    setCurrentBar(0);
    setCountInBeat(0);
    setFreeBeat(-1);
    setFreeMetronomeRunning(false);
  }, []);

  useEffect(() => () => {
    stopAll();
    audioRef.current?.close();
  }, [stopAll]);

  const selectPattern = (next: SnarePattern) => {
    stopAll();
    setPatternId(next.id);
    setBpm(next.defaultBpm);
    setSummary(null);
    setJudgeText("「お手本をきく」か「練習スタート」をおしてね");
    setJudgeTone("idle");
  };

  const flashPad = useCallback((hand: SnareHand) => {
    setPadFlash((prev) => ({ ...prev, [hand]: true }));
    window.setTimeout(() => {
      setPadFlash((prev) => ({ ...prev, [hand]: false }));
    }, 110);
  }, []);

  const triggerHit = useCallback((hand: SnareHand, forceAccent = false) => {
    const useAccent = forceAccent || accentMode;
    getAudio().hitSnare(useAccent);
    flashPad(hand);

    if (runStateRef.current !== "playing") return;
    const now = performance.now();
    const hits = expectedHitsRef.current;

    let bestIdx = -1;
    let bestDelta = Infinity;
    for (let i = 0; i < hits.length; i += 1) {
      const target = hits[i];
      if (target.hit) continue;
      const delta = now - target.timeMs;
      if (Math.abs(delta) < Math.abs(bestDelta)) {
        bestDelta = delta;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) return;
    const target = hits[bestIdx];
    const result = judgeSnareHit(bestDelta, target.hand, hand);
    if (result === "miss") return;

    target.hit = true;
    if (result === "perfect") {
      statsRef.current.perfect += 1;
      setJudgeText("ピッタリ！");
      setJudgeTone("perfect");
    } else if (result === "good") {
      statsRef.current.good += 1;
      setJudgeText("おしい！ いい感じ！");
      setJudgeTone("good");
    } else {
      statsRef.current.wrongHand += 1;
      setJudgeText(`タイミングOK！（次は ${target.hand === "R" ? "みぎ R" : "ひだり L"}）`);
      setJudgeTone("warn");
    }
  }, [accentMode, flashPad]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "f" || event.key === "F" || event.key === "ArrowLeft") {
        event.preventDefault();
        triggerHit("L", event.shiftKey);
      } else if (event.key === "j" || event.key === "J" || event.key === "ArrowRight") {
        event.preventDefault();
        triggerHit("R", event.shiftKey);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [triggerHit]);

  const startDemo = () => {
    stopAll();
    setSummary(null);
    setRunState("demo");
    setJudgeText("お手本をきいて リズムをおぼえよう！");
    setJudgeTone("idle");

    const stepMs = stepDurationMs(bpm);
    const totalSteps = 32; // 2 bars
    const startTime = performance.now() + 120;
    let lastPlayedStep = -1;

    const tick = () => {
      const elapsed = performance.now() - startTime;
      if (elapsed < 0) {
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }
      const globalStep = Math.floor(elapsed / stepMs);
      if (globalStep >= totalSteps) {
        stopAll();
        setJudgeText("お手本おわり！ 練習スタートをおしてたたいてみよう");
        return;
      }
      if (globalStep > lastPlayedStep) {
        lastPlayedStep = globalStep;
        const barStep = globalStep % 16;
        setActiveStep(barStep);
        setCurrentBar(Math.floor(globalStep / 16) + 1);
        if (metronomeOn && barStep % 4 === 0) {
          getAudio().playClick(barStep === 0);
        }
        const note = noteByStep.get(barStep);
        if (note) {
          getAudio().hitSnare(note.accent);
          flashPad(note.hand);
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const startPractice = () => {
    stopAll();
    setSummary(null);
    statsRef.current = { perfect: 0, good: 0, wrongHand: 0 };
    setRunState("count-in");
    setJudgeText("カウントに合わせて スタート！");
    setJudgeTone("idle");

    const stepMs = stepDurationMs(bpm);
    const countInSteps = 16; // 1 bar count-in
    const playSteps = SNARE_PRACTICE_BARS * 16;
    const startTime = performance.now() + 120;

    // Precompute every expected hit timestamp for all 4 bars
    const hits: ExpectedHit[] = [];
    for (let bar = 0; bar < SNARE_PRACTICE_BARS; bar += 1) {
      for (const note of pattern.notes) {
        const globalStep = countInSteps + bar * 16 + note.step;
        hits.push({
          index: hits.length,
          timeMs: startTime + globalStep * stepMs,
          hand: note.hand,
          accent: Boolean(note.accent),
          hit: false,
        });
      }
    }
    expectedHitsRef.current = hits;

    let lastStep = -1;
    const tick = () => {
      const elapsed = performance.now() - startTime;
      if (elapsed < 0) {
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }
      const globalStep = Math.floor(elapsed / stepMs);
      if (globalStep >= countInSteps + playSteps + 2) {
        stopAll();
        const finalStats = { ...statsRef.current };
        const totalNotes = hits.length;
        setRunState("complete");
        setJudgeText("4小節たたききったよ！ おつかれさま！");
        setJudgeTone("perfect");

        void studyStorage.awardPracticePoints(SNARE_COMPLETION_POINTS, new Date().toISOString())
          .then(() => {
            setSummary({ ...finalStats, totalNotes, pointsAwarded: SNARE_COMPLETION_POINTS });
          })
          .catch(() => {
            setSummary({ ...finalStats, totalNotes, pointsAwarded: 0 });
          });
        return;
      }

      if (globalStep > lastStep) {
        lastStep = globalStep;
        if (globalStep < countInSteps) {
          const beat = Math.floor(globalStep / 4) + 1;
          setCountInBeat(beat);
          if (globalStep % 4 === 0) {
            getAudio().playClick(globalStep === 0);
            setJudgeText(`${beat}・${beat === 4 ? "スタート！" : ""}`);
          }
        } else if (globalStep < countInSteps + playSteps) {
          if (runStateRef.current !== "playing") {
            setRunState("playing");
            setCountInBeat(0);
          }
          const playStep = globalStep - countInSteps;
          const barStep = playStep % 16;
          setActiveStep(barStep);
          setCurrentBar(Math.floor(playStep / 16) + 1);
          if (metronomeOn && barStep % 4 === 0) {
            getAudio().playClick(barStep === 0);
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const toggleFreeMetronome = () => {
    if (freeMetronomeRunning) {
      stopAll();
      return;
    }
    stopAll();
    setFreeMetronomeRunning(true);
    let beat = 0;
    const playBeat = () => {
      setFreeBeat(beat);
      getAudio().playClick(beat === 0);
      beat = (beat + 1) % 4;
    };
    playBeat();
    timerRef.current = window.setInterval(playBeat, Math.round(60_000 / bpm));
  };

  useEffect(() => {
    if (!freeMetronomeRunning) return undefined;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    let beat = 0;
    timerRef.current = window.setInterval(() => {
      setFreeBeat(beat);
      getAudio().playClick(beat === 0);
      beat = (beat + 1) % 4;
    }, Math.round(60_000 / bpm));
    return undefined;
  }, [bpm, freeMetronomeRunning]);

  const adjustBpm = (delta: number) => {
    setBpm((current) => Math.max(MIN_BPM, Math.min(MAX_BPM, current + delta)));
  };

  const switchMode = (nextMode: Mode) => {
    stopAll();
    setSummary(null);
    setMode(nextMode);
  };

  const isRunning = runState === "demo" || runState === "count-in" || runState === "playing";

  return (
    <div className="app-shell snare-shell">
      <header className="topbar practice-topbar">
        <button className="brand brand-button" type="button" onClick={onHome}>
          <span className="brand-mark">学</span><span>おさらいノート</span>
        </button>
        <div className="spike-label">スネアドラム</div>
        <div className="practice-header-end">
          <button className="compact-header-button" type="button" onClick={onHome}>ホーム</button>
        </div>
      </header>

      <main className="snare-workspace">
        <section className="snare-panel">
          <div className="snare-top-bar">
            <div className="segmented" role="tablist" aria-label="スネアの練習モード">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "practice"}
                className={mode === "practice" ? "selected" : ""}
                onClick={() => switchMode("practice")}
              >
                リズム練習
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "free"}
                className={mode === "free" ? "selected" : ""}
                onClick={() => switchMode("free")}
              >
                じゆうたたき
              </button>
            </div>

            <div className="snare-tempo-controls" aria-label="テンポ設定">
              <button type="button" onClick={() => adjustBpm(-5)} disabled={isRunning} aria-label="テンポを5おそく">−5</button>
              <span className="snare-bpm-label">BPM <strong>{bpm}</strong></span>
              <button type="button" onClick={() => adjustBpm(5)} disabled={isRunning} aria-label="テンポを5はやく">＋5</button>
            </div>
          </div>

          {mode === "practice" ? (
            <>
              <div className="snare-pattern-list" role="group" aria-label="練習パターンをえらぶ">
                {SNARE_PATTERNS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`snare-pattern-chip ${item.id === pattern.id ? "selected" : ""}`}
                    disabled={isRunning}
                    onClick={() => selectPattern(item)}
                  >
                    <small>{item.level}</small>
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>

              <div className="snare-score-card">
                <div className="snare-score-head">
                  <div>
                    <h2>{pattern.name}</h2>
                    <p>{pattern.rhythmWords} — {pattern.description}</p>
                  </div>
                  <span className="snare-bar-badge">
                    {runState === "count-in"
                      ? `カウント ${countInBeat}`
                      : runState === "playing"
                        ? `${currentBar} / ${SNARE_PRACTICE_BARS}小節`
                        : runState === "demo"
                          ? `お手本 ${currentBar} / 2小節`
                          : `${SNARE_PRACTICE_BARS}小節`}
                  </span>
                </div>

                <div className="snare-grid" aria-label="1小節のリズム譜">
                  {Array.from({ length: 16 }, (_, step) => {
                    const note = noteByStep.get(step);
                    const isBeatHead = step % 4 === 0;
                    const isActive = activeStep === step;
                    return (
                      <div
                        key={step}
                        className={`snare-cell ${isBeatHead ? "is-beat" : ""} ${note ? `has-note hand-${note.hand}` : ""} ${isActive ? "is-active" : ""}`}
                      >
                        <span className="snare-beat-num">{isBeatHead ? step / 4 + 1 : ""}</span>
                        {note ? (
                          <>
                            <span className="snare-accent-mark">{note.accent ? ">" : ""}</span>
                            <strong className="snare-hand-badge">{note.hand}</strong>
                          </>
                        ) : (
                          <span className="snare-rest-dot" aria-hidden="true">·</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className={`snare-judge snare-judge-${judgeTone}`} role="status" aria-live="polite">
                  {judgeText}
                </div>

                {summary && (
                  <div className="snare-summary" role="status">
                    <span>ピッタリ <strong>{summary.perfect}</strong></span>
                    <span>おしい <strong>{summary.good}</strong></span>
                    <span>手じゅんちがい <strong>{summary.wrongHand}</strong></span>
                    {summary.pointsAwarded > 0 && (
                      <span className="snare-summary-points">＋{summary.pointsAwarded}ポイント！</span>
                    )}
                  </div>
                )}

                <div className="snare-controls-row">
                  <button
                    type="button"
                    className="snare-primary-btn"
                    onClick={isRunning ? stopAll : startPractice}
                  >
                    {isRunning ? "ストップ" : "練習スタート（4小節）"}
                  </button>
                  <button
                    type="button"
                    className="snare-secondary-btn"
                    disabled={isRunning}
                    onClick={startDemo}
                  >
                    お手本をきく
                  </button>
                  <label className="snare-toggle">
                    <input
                      type="checkbox"
                      checked={metronomeOn}
                      onChange={(event) => setMetronomeOn(event.target.checked)}
                    />
                    <span>メトロノーム</span>
                  </label>
                </div>
              </div>
            </>
          ) : (
            <div className="snare-free-card">
              <div className="snare-free-beats" aria-label="メトロノームの拍">
                {[0, 1, 2, 3].map((beat) => (
                  <span key={beat} className={`snare-beat-lamp ${freeBeat === beat ? "is-lit" : ""}`}>
                    {beat + 1}
                  </span>
                ))}
              </div>
              <div className="snare-controls-row">
                <button type="button" className="snare-primary-btn" onClick={toggleFreeMetronome}>
                  {freeMetronomeRunning ? "メトロノームを止める" : "メトロノーム スタート"}
                </button>
                <label className="snare-toggle">
                  <input
                    type="checkbox"
                    checked={accentMode}
                    onChange={(event) => setAccentMode(event.target.checked)}
                  />
                  <span>つよく叩く（アクセント）</span>
                </label>
              </div>
            </div>
          )}

          <div className="snare-pads" role="group" aria-label="スネアドラムパッド">
            <button
              type="button"
              className={`snare-pad snare-pad-left ${padFlash.L ? "is-hit" : ""}`}
              onPointerDown={(event) => {
                event.preventDefault();
                triggerHit("L");
              }}
            >
              <strong>L</strong>
              <span>ひだり</span>
            </button>
            <button
              type="button"
              className={`snare-pad snare-pad-right ${padFlash.R ? "is-hit" : ""}`}
              onPointerDown={(event) => {
                event.preventDefault();
                triggerHit("R");
              }}
            >
              <strong>R</strong>
              <span>みぎ</span>
            </button>
          </div>
          <p className="snare-pad-hint">両手でL・Rを交互にタップ！（パソコンは F / J キーでもたたけます）</p>
        </section>
      </main>
    </div>
  );
}
