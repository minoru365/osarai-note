import { useEffect, useRef, useState } from "react";
import {
  MEMORY_SYMBOLS,
  calculateMemoryScore,
  createMemoryDeck,
  type MemoryCard,
  type MemorySymbolId,
} from "../miniGames";

type Props = {
  onFinish: (score: number, summary: string) => void;
};

function SymbolSvg({ symbol }: { symbol: MemorySymbolId }) {
  switch (symbol) {
    case "chick":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <circle cx="32" cy="36" r="19" fill="#f7cf46" />
          <circle cx="25" cy="32" r="3" fill="#25332d" />
          <circle cx="39" cy="32" r="3" fill="#25332d" />
          <polygon points="32,35 27,42 37,42" fill="#e67e22" />
          <path d="M26 17 Q32 10 38 17" fill="none" stroke="#f7cf46" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case "rabbit":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <ellipse cx="24" cy="18" rx="6" ry="14" fill="#f3d5d5" stroke="#c89b9b" strokeWidth="2" />
          <ellipse cx="40" cy="18" rx="6" ry="14" fill="#f3d5d5" stroke="#c89b9b" strokeWidth="2" />
          <circle cx="32" cy="40" r="17" fill="#fff4f4" stroke="#c89b9b" strokeWidth="2" />
          <circle cx="26" cy="38" r="2.8" fill="#25332d" />
          <circle cx="38" cy="38" r="2.8" fill="#25332d" />
          <ellipse cx="32" cy="43" rx="3.5" ry="2.5" fill="#e38b96" />
        </svg>
      );
    case "fox":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <polygon points="14,14 27,26 16,32" fill="#e2843b" />
          <polygon points="50,14 37,26 48,32" fill="#e2843b" />
          <polygon points="32,54 14,30 50,30" fill="#e2843b" />
          <polygon points="32,54 22,40 42,40" fill="#fff5e6" />
          <circle cx="25" cy="35" r="2.8" fill="#25332d" />
          <circle cx="39" cy="35" r="2.8" fill="#25332d" />
          <circle cx="32" cy="49" r="3" fill="#25332d" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <polygon
            points="32,8 39,24 56,25 43,36 47,53 32,44 17,53 21,36 8,25 25,24"
            fill="#f5b82e"
            stroke="#c48715"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "flower":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <circle cx="32" cy="18" r="10" fill="#f08ca3" />
          <circle cx="46" cy="29" r="10" fill="#f08ca3" />
          <circle cx="41" cy="45" r="10" fill="#f08ca3" />
          <circle cx="23" cy="45" r="10" fill="#f08ca3" />
          <circle cx="18" cy="29" r="10" fill="#f08ca3" />
          <circle cx="32" cy="32" r="9" fill="#f7cf46" />
        </svg>
      );
    case "apple":
      return (
        <svg viewBox="0 0 64 64" className="memory-svg" aria-hidden="true" focusable="false">
          <path d="M32 18 C32 12 38 9 42 11" fill="none" stroke="#5b3e2b" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="40" cy="15" rx="7" ry="4" transform="rotate(-25 40 15)" fill="#4d9a6a" />
          <path d="M32 22 C20 18 13 30 16 43 C19 53 27 56 32 52 C37 56 45 53 48 43 C51 30 44 18 32 22 Z" fill="#d94f4f" />
          <ellipse cx="24" cy="31" rx="3" ry="6" transform="rotate(-15 24 31)" fill="#f49b9b" />
        </svg>
      );
  }
}

export function MemoryMatchGame({ onFinish }: Props) {
  const [deck] = useState<MemoryCard[]>(() => createMemoryDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedSymbols, setMatchedSymbols] = useState<Set<MemorySymbolId>>(() => new Set());
  const [turns, setTurns] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [locked, setLocked] = useState(false);
  const [message, setMessage] = useState("カードを2まい めくってみよう！");
  const elapsedRef = useRef(0);
  const finishedRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      setElapsed((current) => {
        const next = current + 1;
        elapsedRef.current = next;
        return next;
      });
    }, 1000);
    return () => {
      window.clearInterval(timer);
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleFlip = (index: number) => {
    if (locked || finishedRef.current) return;
    const card = deck[index];
    if (!card || matchedSymbols.has(card.symbol) || flippedIndices.includes(index)) return;

    const nextFlipped = [...flippedIndices, index];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length < 2) {
      setMessage("もう1まい えらんでね");
      return;
    }

    const nextTurns = turns + 1;
    setTurns(nextTurns);
    const first = deck[nextFlipped[0]];
    const second = deck[nextFlipped[1]];

    if (first.symbol === second.symbol) {
      const nextMatched = new Set(matchedSymbols);
      nextMatched.add(first.symbol);
      setMatchedSymbols(nextMatched);
      setFlippedIndices([]);
      setMessage(`やったね！「${first.label}」のペア！`);

      if (nextMatched.size === MEMORY_SYMBOLS.length) {
        finishedRef.current = true;
        const finalScore = calculateMemoryScore(nextTurns, elapsedRef.current);
        timeoutRef.current = window.setTimeout(() => {
          onFinishRef.current(finalScore, `${nextTurns}かい・${elapsedRef.current}びょうで ぜんぶそろえたよ！`);
        }, 550);
      }
    } else {
      setLocked(true);
      setMessage("おしい！ 絵をおぼえておこう");
      timeoutRef.current = window.setTimeout(() => {
        setFlippedIndices([]);
        setLocked(false);
      }, 750);
    }
  };

  return (
    <div className="minigame-play-area">
      <div className="minigame-hud" aria-live="polite">
        <div className="minigame-stat"><span>そろえたペア</span><strong>{matchedSymbols.size} / {MEMORY_SYMBOLS.length}</strong></div>
        <div className="minigame-stat"><span>めくった回数</span><strong>{turns}かい</strong></div>
        <div className="minigame-stat"><span>じかん</span><strong>{elapsed}びょう</strong></div>
      </div>

      <p className="minigame-status" aria-live="polite">{message}</p>

      <div className="memory-grid" role="group" aria-label="絵あわせカード">
        {deck.map((card, index) => {
          const matched = matchedSymbols.has(card.symbol);
          const revealed = matched || flippedIndices.includes(index);
          return (
            <button
              key={card.uid}
              type="button"
              className={`memory-card ${revealed ? "is-open" : ""} ${matched ? "is-matched" : ""}`}
              aria-label={revealed ? card.label : `カード ${index + 1}`}
              aria-pressed={revealed}
              disabled={locked && !revealed}
              onClick={() => handleFlip(index)}
            >
              {revealed ? (
                <>
                  <SymbolSvg symbol={card.symbol} />
                  <span>{card.label}</span>
                </>
              ) : (
                <span className="memory-back" aria-hidden="true">？</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
