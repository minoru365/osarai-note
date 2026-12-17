import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SnareAudioEngine } from "./snareAudio";
import {
  SNARE_CATEGORIES,
  SNARE_COMPLETION_POINTS,
  SNARE_PATTERNS,
  TIME_SIGNATURE_META,
  evaluateSnareRank,
  getEffectiveBars,
  judgeSnareHit,
  resolvePatternNotes,
  stepDurationMs,
  type SnareHand,
  type SnarePattern,
  type SnareRank,
  type SnareTimeSignature,
} from "./snarePatterns";
import { SnareScore, type NoteVisualResult } from "./SnareScore";
import { studyStorage } from "./storage/indexedDb";

type Props = {
  onHome: () => void;
};

type Mode = "practice" | "free";
type RunState = "idle" | "demo" | "loop" | "count-in" | "playing" | "complete";

type ExpectedHit = {
  index: number;
  noteKey: string;
  timeMs: number;
  hand: SnareHand;
  accent: boolean;
  hit: boolean;
  missed: boolean;
};

type PracticeSummary = {
  perfect: number;
  good: number;
  wrongHand: number;
  maxCombo: number;
  totalNotes: number;
  rank: SnareRank;
  pointsAwarded: number;
};

type PadBurst = {
  id: number;
  hand: SnareHand;
  text: string;
  tone: "perfect" | "good" | "combo" | "warn";
};

const MIN_BPM = 55;
const MAX_BPM = 160;
const TEMPO_PRESETS = [72, 88, 100, 120, 140] as const;

const RANK_LABELS: Record<SnareRank, { title: string; badge: string }> = {
  perfect: { title: "パーフェクト！！", badge: "★★★" },
  great: { title: "すごい！バッチリ！", badge: "★★☆" },
  good: { title: "よくできたよ！", badge: "★☆☆" },
};

export function SnareDrumPractice({ onHome }: Props) {
  const [mode, setMode] = useState<Mode>("practice");
  const [patternId, setPatternId] = useState<string>(SNARE_PATTERNS[0].id);
  const [flipHands, setFlipHands] = useState(false);
  const [bpm, setBpm] = useState<number>(SNARE_PATTERNS[0].defaultBpm);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [guideSnareOn, setGuideSnareOn] = useState(true);
  const [accentMode, setAccentMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [runState, setRunState] = useState<RunState>("idle");
  const [activeGlobalStep, setActiveGlobalStep] = useState<number>(-1);
  const [currentBar, setCurrentBar] = useState(0);
  const [countInText, setCountInText] = useState("");
  const [freeTimeSig, setFreeTimeSig] = useState<SnareTimeSignature>("4/4");
  const [freeBeat, setFreeBeat] = useState(-1);
  const [freeMetronomeRunning, setFreeMetronomeRunning] = useState(false);

  const [combo, setCombo] = useState(0);
  const [comboMilestone, setComboMilestone] = useState<string | null>(null);
  const [noteResults, setNoteResults] = useState<Map<string, NoteVisualResult>>(() => new Map());
  const [padBursts, setPadBursts] = useState<PadBurst[]>([]);

  const [judgeText, setJudgeText] = useState("「お手本」か「練習スタート」をおしてね");
  const [judgeTone, setJudgeTone] = useState<"idle" | "perfect" | "good" | "warn">("idle");
  const [padFlash, setPadFlash] = useState<{ L: boolean; R: boolean }>({ L: false, R: false });
  const [summary, setSummary] = useState<PracticeSummary | null>(null);

  const audioRef = useRef<SnareAudioEngine | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const burstIdRef = useRef(0);
  const expectedHitsRef = useRef<ExpectedHit[]>([]);
  const statsRef = useRef({ perfect: 0, good: 0, wrongHand: 0, combo: 0, maxCombo: 0 });
  const runStateRef = useRef<RunState>("idle");
  runStateRef.current = runState;

  const pattern: SnarePattern = useMemo(
    () => SNARE_PATTERNS.find((item) => item.id === patternId) ?? SNARE_PATTERNS[0],
    [patternId],
  );

  const patternIndex = useMemo(
    () => Math.max(0, SNARE_PATTERNS.findIndex((item) => item.id === pattern.id)),
    [pattern.id],
  );

  const meta = TIME_SIGNATURE_META[pattern.timeSignature];
  const effectiveBars = useMemo(() => getEffectiveBars(pattern, flipHands), [pattern, flipHands]);
  const resolvedNotes = useMemo(() => resolvePatternNotes(pattern, flipHands), [pattern, flipHands]);
  const noteByGlobalStep = useMemo(() => {
    const map = new Map<number, { hand: SnareHand; accent: boolean }>();
    for (const note of resolvedNotes) {
      map.set(note.globalStep, { hand: note.hand, accent: note.accent });
    }
    return map;
  }, [resolvedNotes]);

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
    setActiveGlobalStep(-1);
    setCurrentBar(0);
    setCountInText("");
    setFreeBeat(-1);
    setFreeMetronomeRunning(false);
  }, []);

  useEffect(() => () => {
    stopAll();
    audioRef.current?.close();
  }, [stopAll]);

  const resetVisualFeedback = useCallback(() => {
    setSummary(null);
    setCombo(0);
    setComboMilestone(null);
    setNoteResults(new Map());
    setPadBursts([]);
  }, []);

  const selectPattern = (next: SnarePattern) => {
    stopAll();
    resetVisualFeedback();
    setPatternId(next.id);
    setBpm(next.defaultBpm);
    if (!next.canFlipHands) setFlipHands(false);
    setJudgeText("「お手本」か「練習スタート」をおしてね");
    setJudgeTone("idle");
  };

  const stepPattern = (delta: number) => {
    const nextIdx = (patternIndex + delta + SNARE_PATTERNS.length) % SNARE_PATTERNS.length;
    selectPattern(SNARE_PATTERNS[nextIdx]);
  };

  const flashPad = useCallback((hand: SnareHand) => {
    setPadFlash((prev) => ({ ...prev, [hand]: true }));
    window.setTimeout(() => {
      setPadFlash((prev) => ({ ...prev, [hand]: false }));
    }, 110);
  }, []);

  const spawnBurst = useCallback((hand: SnareHand, text: string, tone: PadBurst["tone"]) => {
    const id = ++burstIdRef.current;
    setPadBursts((prev) => [...prev.slice(-4), { id, hand, text, tone }]);
    window.setTimeout(() => {
      setPadBursts((prev) => prev.filter((item) => item.id !== id));
    }, 650);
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
      if (target.hit || target.missed) continue;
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
    setNoteResults((prev) => {
      const next = new Map(prev);
      next.set(target.noteKey, result);
      return next;
    });

    if (result === "perfect" || result === "good") {
      if (result === "perfect") statsRef.current.perfect += 1;
      else statsRef.current.good += 1;

      statsRef.current.combo += 1;
      const nextCombo = statsRef.current.combo;
      if (nextCombo > statsRef.current.maxCombo) {
        statsRef.current.maxCombo = nextCombo;
      }
      setCombo(nextCombo);

      if (nextCombo > 0 && nextCombo % 5 === 0) {
        const banner = nextCombo >= 15
          ? `★ ${nextCombo}コンボ！すごいぞ！`
          : nextCombo >= 10
            ? `★ ${nextCombo}コンボ！ノってきた！`
            : `★ ${nextCombo}コンボ！`;
        setComboMilestone(banner);
        getAudio().playComboChime(nextCombo);
        spawnBurst(hand, `${nextCombo}コンボ！`, "combo");
        window.setTimeout(() => setComboMilestone(null), 1100);
      } else {
        spawnBurst(hand, result === "perfect" ? "★ ピッタリ！" : "いい感じ！", result);
      }

      setJudgeText(result === "perfect" ? "★ ピッタリ！" : "おしい！ いい感じ！");
      setJudgeTone(result);
    } else {
      statsRef.current.wrongHand += 1;
      statsRef.current.combo = 0;
      setCombo(0);
      spawnBurst(hand, target.hand === "R" ? "つぎは R" : "つぎは L", "warn");
      setJudgeText(`タイミングOK！（ここは ${target.hand === "R" ? "みぎ R" : "ひだり L"} だよ）`);
      setJudgeTone("warn");
    }
  }, [accentMode, flashPad, spawnBurst]);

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

  const startGuidePlayback = (loop: boolean) => {
    stopAll();
    resetVisualFeedback();
    setRunState(loop ? "loop" : "demo");
    setJudgeText(
      loop
        ? "くりかえし再生中！ パッドで合わせてたたいてみよう"
        : "お手本をきいて リズムと手順をおぼえよう！",
    );
    setJudgeTone("idle");

    const stepMs = stepDurationMs(bpm, pattern.timeSignature);
    const totalPhraseSteps = pattern.bars.length * meta.stepsPerBar;
    const countInSteps = loop ? meta.stepsPerBar : 0;
    const startTime = performance.now() + 120;
    let lastGlobalStep = -1;

    const tick = () => {
      const elapsed = performance.now() - startTime;
      if (elapsed < 0) {
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }
      const rawStep = Math.floor(elapsed / stepMs);
      if (!loop && rawStep >= totalPhraseSteps) {
        stopAll();
        setJudgeText("お手本おわり！ 練習スタートをおしてたたいてみよう");
        return;
      }

      if (rawStep > lastGlobalStep) {
        lastGlobalStep = rawStep;
        if (rawStep < countInSteps) {
          const beatIdx = meta.clickSteps.indexOf(rawStep);
          if (beatIdx !== -1) {
            getAudio().playClick(meta.strongClickSteps.includes(rawStep));
            setCountInText(`${beatIdx + 1}`);
          }
        } else {
          if (countInSteps > 0 && rawStep === countInSteps) setCountInText("");
          const phraseStep = (rawStep - countInSteps) % totalPhraseSteps;
          const barIndex = Math.floor(phraseStep / meta.stepsPerBar);
          const stepInBar = phraseStep % meta.stepsPerBar;

          setActiveGlobalStep(phraseStep);
          setCurrentBar(barIndex + 1);

          if (metronomeOn && meta.clickSteps.includes(stepInBar)) {
            getAudio().playClick(meta.strongClickSteps.includes(stepInBar));
          }
          const note = noteByGlobalStep.get(phraseStep);
          if (note && (guideSnareOn || !loop)) {
            getAudio().hitSnare(note.accent);
            flashPad(note.hand);
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const startPractice = () => {
    stopAll();
    resetVisualFeedback();
    statsRef.current = { perfect: 0, good: 0, wrongHand: 0, combo: 0, maxCombo: 0 };
    setRunState("count-in");
    setJudgeText("カウントに合わせて スタート！");
    setJudgeTone("idle");

    const stepMs = stepDurationMs(bpm, pattern.timeSignature);
    const countInSteps = meta.stepsPerBar;
    const playSteps = pattern.bars.length * meta.stepsPerBar;
    const startTime = performance.now() + 120;

    const hits: ExpectedHit[] = resolvedNotes.map((note, idx) => ({
      index: idx,
      noteKey: `${note.barIndex}:${note.itemIndex}`,
      timeMs: startTime + (countInSteps + note.globalStep) * stepMs,
      hand: note.hand,
      accent: note.accent,
      hit: false,
      missed: false,
    }));
    expectedHitsRef.current = hits;

    let lastStep = -1;
    const tick = () => {
      const now = performance.now();
      const elapsed = now - startTime;
      if (elapsed < 0) {
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      if (runStateRef.current === "playing") {
        let missedAny = false;
        for (const h of expectedHitsRef.current) {
          if (!h.hit && !h.missed && now - h.timeMs > 235) {
            h.missed = true;
            missedAny = true;
          }
        }
        if (missedAny && statsRef.current.combo > 0) {
          statsRef.current.combo = 0;
          setCombo(0);
        }
      }

      const globalStep = Math.floor(elapsed / stepMs);
      if (globalStep >= countInSteps + playSteps + 2) {
        stopAll();
        const finalStats = { ...statsRef.current };
        const totalNotes = hits.length;
        const rank = evaluateSnareRank(finalStats.perfect, finalStats.good, totalNotes);
        setRunState("complete");
        setJudgeText(`${RANK_LABELS[rank].badge} ${RANK_LABELS[rank].title}`);
        setJudgeTone("perfect");
        getAudio().playFanfare();

        void studyStorage.awardPracticePoints(SNARE_COMPLETION_POINTS, new Date().toISOString())
          .then(() => {
            setSummary({
              perfect: finalStats.perfect,
              good: finalStats.good,
              wrongHand: finalStats.wrongHand,
              maxCombo: finalStats.maxCombo,
              totalNotes,
              rank,
              pointsAwarded: SNARE_COMPLETION_POINTS,
            });
          })
          .catch(() => {
            setSummary({
              perfect: finalStats.perfect,
              good: finalStats.good,
              wrongHand: finalStats.wrongHand,
              maxCombo: finalStats.maxCombo,
              totalNotes,
              rank,
              pointsAwarded: 0,
            });
          });
        return;
      }

      if (globalStep > lastStep) {
        lastStep = globalStep;
        if (globalStep < countInSteps) {
          const beatIdx = meta.clickSteps.indexOf(globalStep);
          if (beatIdx !== -1) {
            const beatNum = beatIdx + 1;
            const isLastBeat = beatNum === meta.beatsPerBar;
            getAudio().playClick(meta.strongClickSteps.includes(globalStep));
            setCountInText(`${beatNum}`);
            setJudgeText(isLastBeat ? `${beatNum}・スタート！` : `${beatNum}・`);
          }
        } else if (globalStep < countInSteps + playSteps) {
          if (runStateRef.current !== "playing") {
            setRunState("playing");
            setCountInText("");
          }
          const phraseStep = globalStep - countInSteps;
          const barIndex = Math.floor(phraseStep / meta.stepsPerBar);
          const stepInBar = phraseStep % meta.stepsPerBar;
          setActiveGlobalStep(phraseStep);
          setCurrentBar(barIndex + 1);
          if (metronomeOn && meta.clickSteps.includes(stepInBar)) {
            getAudio().playClick(meta.strongClickSteps.includes(stepInBar));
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
    const freeMeta = TIME_SIGNATURE_META[freeTimeSig];
    const beatMs = Math.round(stepDurationMs(bpm, freeTimeSig) * freeMeta.stepsPerBeat);
    let beat = 0;
    const playBeat = () => {
      setFreeBeat(beat);
      const stepInBar = freeMeta.clickSteps[beat] ?? 0;
      getAudio().playClick(freeMeta.strongClickSteps.includes(stepInBar));
      beat = (beat + 1) % freeMeta.beatsPerBar;
    };
    playBeat();
    timerRef.current = window.setInterval(playBeat, beatMs);
  };

  const changeBpm = (next: number) => {
    const clamped = Math.max(MIN_BPM, Math.min(MAX_BPM, next));
    setBpm(clamped);
    if (freeMetronomeRunning) {
      stopAll();
    }
  };

  const isRunning = runState === "demo" || runState === "loop" || runState === "count-in" || runState === "playing";
  const freeBeatsCount = TIME_SIGNATURE_META[freeTimeSig].beatsPerBar;

  return (
    <div className="screen">
      <header className="topbar">
        <button className="brand brand-button" type="button" onClick={() => { stopAll(); onHome(); }}>
          <span className="brand-mark">学</span><span>おさらいノート</span>
        </button>
        <div className="spike-label">スネアドラム</div>
        <div className="practice-header-end">
          <button className="compact-header-button" type="button" onClick={() => { stopAll(); onHome(); }}>
            ホーム
          </button>
        </div>
      </header>

      <main className="snare-workspace">
        <section className="snare-panel">
          <div className="snare-mode-bar">
            <div className="snare-hand-switch" role="tablist" aria-label="スネア練習モード">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "practice"}
                className={mode === "practice" ? "active" : ""}
                onClick={() => { stopAll(); setMode("practice"); }}
              >
                リズム譜練習
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "free"}
                className={mode === "free" ? "active" : ""}
                onClick={() => { stopAll(); setMode("free"); }}
              >
                じゆうたたき
              </button>
            </div>
            {mode === "practice" && (
              <button
                type="button"
                className={`snare-settings-btn${settingsOpen ? " active" : ""}`}
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((prev) => !prev)}
              >
                音・せってい
              </button>
            )}
          </div>

          {mode === "practice" ? (
            <>
              {/* Compact top toolbar: Phrase selector + Tempo */}
              <div className="snare-compact-bar">
                <div className="snare-picker-group">
                  <button
                    type="button"
                    className="snare-nav-btn"
                    aria-label="まえの曲"
                    onClick={() => stepPattern(-1)}
                    disabled={isRunning}
                  >
                    ◀
                  </button>
                  <select
                    className="snare-pattern-select"
                    aria-label="練習フレーズを選ぶ"
                    value={pattern.id}
                    disabled={isRunning}
                    onChange={(e) => {
                      const next = SNARE_PATTERNS.find((item) => item.id === e.target.value);
                      if (next) selectPattern(next);
                    }}
                  >
                    {SNARE_CATEGORIES.map((category) => (
                      <optgroup key={category} label={category}>
                        {SNARE_PATTERNS.filter((item) => item.category === category).map((item) => (
                          <option key={item.id} value={item.id}>
                            [{item.timeSignature}] {item.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="snare-nav-btn"
                    aria-label="つぎの曲"
                    onClick={() => stepPattern(1)}
                    disabled={isRunning}
                  >
                    ▶
                  </button>
                </div>

                <div className="snare-right-tools">
                  <div className="snare-tempo-controls" aria-label="テンポ調整">
                    <button type="button" onClick={() => changeBpm(bpm - 5)} disabled={isRunning || bpm <= MIN_BPM}>
                      −5
                    </button>
                    <span className="snare-bpm-label">
                      {pattern.bpmUnitLabel} = <strong>{bpm}</strong>
                    </span>
                    <button type="button" onClick={() => changeBpm(bpm + 5)} disabled={isRunning || bpm >= MAX_BPM}>
                      ＋5
                    </button>
                  </div>
                </div>
              </div>

              {settingsOpen && (
                <div className="snare-settings-drawer">
                  <div className="snare-drawer-row">
                    <span className="snare-drawer-label">はやさ</span>
                    <div className="snare-tempo-presets" aria-label="よく使うテンポ">
                      {TEMPO_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`snare-preset-btn${bpm === preset ? " active" : ""}`}
                          onClick={() => changeBpm(preset)}
                          disabled={isRunning}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="snare-drawer-row">
                    <span className="snare-drawer-label">おと・手順</span>
                    <div className="snare-controls-row">
                      {pattern.canFlipHands && (
                        <div className="snare-hand-switch" role="group" aria-label="開始する手">
                          <button
                            type="button"
                            className={!flipHands ? "active" : ""}
                            onClick={() => { resetVisualFeedback(); setFlipHands(false); }}
                            disabled={isRunning}
                          >
                            Rスタート
                          </button>
                          <button
                            type="button"
                            className={flipHands ? "active" : ""}
                            onClick={() => { resetVisualFeedback(); setFlipHands(true); }}
                            disabled={isRunning}
                          >
                            Lスタート
                          </button>
                        </div>
                      )}
                      <label className="snare-toggle">
                        <input
                          type="checkbox"
                          checked={metronomeOn}
                          onChange={(e) => setMetronomeOn(e.target.checked)}
                        />
                        <span>メトロノーム</span>
                      </label>
                      <label className="snare-toggle">
                        <input
                          type="checkbox"
                          checked={guideSnareOn}
                          onChange={(e) => setGuideSnareOn(e.target.checked)}
                        />
                        <span>お手本スネア音</span>
                      </label>
                      <label className="snare-toggle">
                        <input
                          type="checkbox"
                          checked={accentMode}
                          onChange={(e) => setAccentMode(e.target.checked)}
                        />
                        <span>つよく打つ</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div className="snare-score-card">
                <div className="snare-score-head">
                  <div>
                    <h2>{pattern.name}</h2>
                    <p>{pattern.tip ?? pattern.description}</p>
                  </div>
                  <div className="snare-head-badges">
                    <span className="snare-bar-badge">
                      {pattern.canFlipHands
                        ? (flipHands ? "Lスタート" : "Rスタート")
                        : (pattern.id.includes("right") ? "みぎ手 R だけ" : "ひだり手 L だけ")}
                    </span>
                    <div className="snare-bar-badge">
                      {runState === "count-in"
                        ? `カウント ${countInText || "1"} / ${meta.beatsPerBar}`
                        : runState === "playing"
                          ? `${currentBar} / ${pattern.bars.length} 小節`
                          : runState === "demo"
                            ? `お手本 ${currentBar} / ${pattern.bars.length} 小節`
                            : runState === "loop"
                              ? `くりかえし ${currentBar || 1} / ${pattern.bars.length} 小節`
                              : `${pattern.timeSignature}拍子・${pattern.bars.length}小節`}
                    </div>
                  </div>
                </div>

                <SnareScore
                  bars={effectiveBars}
                  timeSignature={pattern.timeSignature}
                  activeGlobalStep={activeGlobalStep}
                  noteResults={noteResults}
                />

                <div className="snare-status-row">
                  <div className={`snare-judge snare-judge-${judgeTone}`} aria-live="polite">
                    {judgeText}
                  </div>
                  {combo >= 2 && (
                    <div
                      className={`snare-combo-badge${combo >= 10 ? " is-hot" : combo >= 5 ? " is-warm" : ""}`}
                      aria-live="polite"
                    >
                      <strong>{combo}</strong>
                      <span>コンボ！</span>
                    </div>
                  )}
                </div>

                {comboMilestone && (
                  <div className="snare-combo-banner" role="status">
                    {comboMilestone}
                  </div>
                )}

                {summary && (
                  <div className={`snare-summary snare-summary-${summary.rank}`} role="status">
                    <span className="snare-summary-rank">
                      {RANK_LABELS[summary.rank].badge} {RANK_LABELS[summary.rank].title}
                    </span>
                    <span>ピッタリ <strong>{summary.perfect}</strong></span>
                    <span>おしい <strong>{summary.good}</strong></span>
                    <span>さいだいコンボ <strong>{summary.maxCombo}</strong></span>
                    {summary.pointsAwarded > 0 && (
                      <span className="snare-summary-points">＋{summary.pointsAwarded} ポイント！</span>
                    )}
                  </div>
                )}

                <div className="snare-controls-row">
                  {isRunning ? (
                    <button type="button" className="snare-stop-btn" onClick={stopAll}>
                      ストップ
                    </button>
                  ) : (
                    <>
                      <button type="button" className="snare-primary-btn" onClick={startPractice}>
                        練習スタート
                      </button>
                      <button type="button" className="snare-secondary-btn" onClick={() => startGuidePlayback(false)}>
                        お手本
                      </button>
                      <button type="button" className="snare-secondary-btn" onClick={() => startGuidePlayback(true)}>
                        くりかえし
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="snare-free-card">
              <div className="snare-score-head">
                <div>
                  <h2>じゆうたたき</h2>
                  <p>好きな拍子とテンポで、メトロノームに合わせてスネアをたたこう！</p>
                </div>
                <div className="snare-controls-row">
                  <div className="snare-tempo-controls" aria-label="テンポ調整">
                    <button type="button" onClick={() => changeBpm(bpm - 5)} disabled={bpm <= MIN_BPM}>
                      −5
                    </button>
                    <span className="snare-bpm-label">
                      ♩ = <strong>{bpm}</strong>
                    </span>
                    <button type="button" onClick={() => changeBpm(bpm + 5)} disabled={bpm >= MAX_BPM}>
                      ＋5
                    </button>
                  </div>
                  <div className="snare-hand-switch" role="group" aria-label="自由叩きの拍子">
                    {(["4/4", "2/4", "3/4", "6/8"] as const).map((sig) => (
                      <button
                        key={sig}
                        type="button"
                        className={freeTimeSig === sig ? "active" : ""}
                        onClick={() => { stopAll(); setFreeTimeSig(sig); }}
                      >
                        {sig}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="snare-primary-btn" onClick={toggleFreeMetronome}>
                    {freeMetronomeRunning ? "ストップ" : "メトロノーム開始"}
                  </button>
                </div>
              </div>
              <div className="snare-free-beats" aria-label="メトロノーム拍表示">
                {Array.from({ length: freeBeatsCount }, (_, index) => (
                  <span
                    key={index}
                    className={`snare-beat-lamp${freeBeat === index ? " is-lit" : ""}`}
                  >
                    {index + 1}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="snare-pads" role="group" aria-label="スネアドラムパッド">
            <button
              type="button"
              className={`snare-pad snare-pad-left${padFlash.L ? " is-hit" : ""}`}
              onPointerDown={(e) => { e.preventDefault(); triggerHit("L"); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); triggerHit("L"); } }}
            >
              {padBursts.filter((b) => b.hand === "L").map((b) => (
                <span key={b.id} className={`snare-pad-burst snare-burst-${b.tone}`} aria-hidden="true">
                  {b.text}
                </span>
              ))}
              <strong>L</strong>
              <span>ひだり手</span>
            </button>
            <button
              type="button"
              className={`snare-pad snare-pad-right${padFlash.R ? " is-hit" : ""}`}
              onPointerDown={(e) => { e.preventDefault(); triggerHit("R"); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); triggerHit("R"); } }}
            >
              {padBursts.filter((b) => b.hand === "R").map((b) => (
                <span key={b.id} className={`snare-pad-burst snare-burst-${b.tone}`} aria-hidden="true">
                  {b.text}
                </span>
              ))}
              <strong>R</strong>
              <span>みぎ手</span>
            </button>
          </div>
          <p className="snare-pad-hint">
            タブレット・スマホはパッドをタップ（PCは F / ← でひだり手、J / → でみぎ手）
          </p>
        </section>
      </main>
    </div>
  );
}
