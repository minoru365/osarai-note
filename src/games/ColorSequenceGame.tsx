import { useCallback, useEffect, useRef, useState } from "react";
import { nextSequenceStep, type SequencePadId } from "../miniGames";

type Props = {
  onFinish: (score: number, summary: string) => void;
};

type PadConfig = {
  id: SequencePadId;
  label: string;
  className: string;
  freq: number;
};

const PADS: readonly PadConfig[] = [
  { id: 0, label: "みどり", className: "pad-green", freq: 523.25 },
  { id: 1, label: "きいろ", className: "pad-yellow", freq: 659.25 },
  { id: 2, label: "あお", className: "pad-blue", freq: 783.99 },
  { id: 3, label: "あか", className: "pad-red", freq: 1046.5 },
];

function PadShape({ id }: { id: SequencePadId }) {
  switch (id) {
    case 0:
      return (
        <svg viewBox="0 0 48 48" className="sequence-shape" aria-hidden="true" focusable="false">
          <circle cx="24" cy="24" r="15" fill="currentColor" />
        </svg>
      );
    case 1:
      return (
        <svg viewBox="0 0 48 48" className="sequence-shape" aria-hidden="true" focusable="false">
          <polygon points="24,6 29,18 42,19 32,27 35,40 24,33 13,40 16,27 6,19 19,18" fill="currentColor" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 48 48" className="sequence-shape" aria-hidden="true" focusable="false">
          <polygon points="24,8 41,38 7,38" fill="currentColor" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 48 48" className="sequence-shape" aria-hidden="true" focusable="false">
          <rect x="10" y="10" width="28" height="28" rx="5" fill="currentColor" />
        </svg>
      );
  }
}

export function ColorSequenceGame({ onFinish }: Props) {
  const [sequence, setSequence] = useState<SequencePadId[]>(() => nextSequenceStep([]));
  const [phase, setPhase] = useState<"showing" | "input" | "done">("showing");
  const [litPad, setLitPad] = useState<SequencePadId | null>(null);
  const [inputIndex, setInputIndex] = useState(0);
  const [clearedRounds, setClearedRounds] = useState(0);
  const [message, setMessage] = useState("ひかる じゅんばんを よくみてね！");
  const timersRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const playTone = useCallback((freq: number) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Audio is optional feedback.
    }
  }, []);

  useEffect(() => {
    if (phase !== "showing") return undefined;
    clearTimers();
    setMessage("ひかる じゅんばんを よくみてね！");
    setLitPad(null);

    const stepMs = 620;
    const lightMs = 380;

    sequence.forEach((padId, idx) => {
      const startAt = 450 + idx * stepMs;
      timersRef.current.push(window.setTimeout(() => {
        setLitPad(padId);
        playTone(PADS[padId].freq);
      }, startAt));
      timersRef.current.push(window.setTimeout(() => {
        setLitPad(null);
      }, startAt + lightMs));
    });

    timersRef.current.push(window.setTimeout(() => {
      setLitPad(null);
      setInputIndex(0);
      setPhase("input");
      setMessage("おなじ じゅんばんで おしてみよう！");
    }, 450 + sequence.length * stepMs + 100));

    return () => {
      clearTimers();
    };
  }, [phase, playTone, sequence]);

  useEffect(() => () => {
    clearTimers();
    void audioCtxRef.current?.close().catch(() => undefined);
  }, []);

  const handlePadClick = (padId: SequencePadId) => {
    if (phase !== "input") return;
    playTone(PADS[padId].freq);
    setLitPad(padId);
    timersRef.current.push(window.setTimeout(() => setLitPad(null), 220));

    const expected = sequence[inputIndex];
    if (padId !== expected) {
      setPhase("done");
      setMessage("ここまで よくおぼえたね！");
      timersRef.current.push(window.setTimeout(() => {
        onFinishRef.current(
          clearedRounds,
          clearedRounds === 0
            ? "つぎは きっとできるよ！ またちょうせんしよう"
            : `${clearedRounds}かい れんぞくで クリアできたよ！`,
        );
      }, 650));
      return;
    }

    const nextIndex = inputIndex + 1;
    if (nextIndex >= sequence.length) {
      const nextCleared = clearedRounds + 1;
      setClearedRounds(nextCleared);
      setMessage(`せいかい！ つぎは ${sequence.length + 1}こ だよ！`);
      setPhase("done");
      timersRef.current.push(window.setTimeout(() => {
        setSequence((prev) => nextSequenceStep(prev));
        setPhase("showing");
      }, 800));
    } else {
      setInputIndex(nextIndex);
      setMessage(`いいね！ あと ${sequence.length - nextIndex}こ`);
    }
  };

  return (
    <div className="minigame-play-area">
      <div className="minigame-hud" aria-live="polite">
        <div className="minigame-stat"><span>クリア数</span><strong>{clearedRounds}かい</strong></div>
        <div className="minigame-stat"><span>いまの長さ</span><strong>{sequence.length}こ</strong></div>
        <div className="minigame-stat"><span>じょうたい</span><strong>{phase === "showing" ? "みるばん" : phase === "input" ? "おすばん" : "つぎへ"}</strong></div>
      </div>

      <p className="minigame-status" aria-live="polite">{message}</p>

      <div className="sequence-grid" role="group" aria-label="ひかりのパネル">
        {PADS.map((pad) => (
          <button
            key={pad.id}
            type="button"
            className={`sequence-pad ${pad.className} ${litPad === pad.id ? "is-lit" : ""}`}
            disabled={phase !== "input"}
            onClick={() => handlePadClick(pad.id)}
          >
            <PadShape id={pad.id} />
            <span>{pad.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
