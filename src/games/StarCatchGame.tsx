import { useEffect, useRef, useState } from "react";
import { scoreForCatchItem, type CatchItemKind } from "../miniGames";

type Props = {
  onFinish: (score: number, summary: string) => void;
};

type FallingItem = {
  id: number;
  x: number; // 10..90 (%)
  y: number; // 0..100 (%)
  speed: number; // % per second
  kind: CatchItemKind;
};

const DURATION_SECONDS = 30;
const BASKET_Y = 86;
const CATCH_HALF_WIDTH = 13;

function ItemSvg({ kind }: { kind: CatchItemKind }) {
  if (kind === "acorn") {
    return (
      <svg viewBox="0 0 40 40" className="catch-item-svg" aria-hidden="true" focusable="false">
        <path d="M20 4 V10" stroke="#5b3e2b" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="20" cy="14" rx="12" ry="6" fill="#7c563a" />
        <path d="M10 16 C10 28 15 35 20 36 C25 35 30 28 30 16 Z" fill="#b38256" />
      </svg>
    );
  }
  const fill = kind === "gold-star" ? "#ffcf33" : "#7ee0b5";
  const stroke = kind === "gold-star" ? "#c27d0e" : "#2f7d5d";
  return (
    <svg viewBox="0 0 40 40" className="catch-item-svg" aria-hidden="true" focusable="false">
      <polygon
        points="20,4 24.5,14 35.5,15 27,22.5 29.5,33.5 20,27.5 10.5,33.5 13,22.5 4.5,15 15.5,14"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StarCatchGame({ onFinish }: Props) {
  const [timeLeft, setTimeLeft] = useState(DURATION_SECONDS);
  const [score, setScore] = useState(0);
  const [caughtCount, setCaughtCount] = useState(0);
  const [basketX, setBasketX] = useState(50);
  const [items, setItems] = useState<FallingItem[]>([]);
  const [toast, setToast] = useState("カゴをうごかして 星をキャッチしよう！");

  const stageRef = useRef<HTMLDivElement | null>(null);
  const basketXRef = useRef(50);
  const itemsRef = useRef<FallingItem[]>([]);
  const nextIdRef = useRef(1);
  const scoreRef = useRef(0);
  const caughtRef = useRef(0);
  const finishedRef = useRef(false);
  const moveDirRef = useRef<-1 | 0 | 1>(0);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const setBasketClamped = (nextX: number) => {
    const clamped = Math.max(11, Math.min(89, nextX));
    basketXRef.current = clamped;
    setBasketX(clamped);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") moveDirRef.current = -1;
      if (event.key === "ArrowRight") moveDirRef.current = 1;
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if ((event.key === "ArrowLeft" && moveDirRef.current === -1)
        || (event.key === "ArrowRight" && moveDirRef.current === 1)) {
        moveDirRef.current = 0;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const speedScale = reducedMotion ? 0.72 : 1;

    const countdown = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(countdown);
          if (!finishedRef.current) {
            finishedRef.current = true;
            window.setTimeout(() => {
              onFinishRef.current(scoreRef.current, `星を ${caughtRef.current}こ キャッチしたよ！`);
            }, 250);
          }
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    let lastTime = performance.now();
    let spawnAccumulator = 0;
    let rafId = 0;

    const tick = (now: number) => {
      if (finishedRef.current) return;
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      if (moveDirRef.current !== 0) {
        setBasketClamped(basketXRef.current + moveDirRef.current * 72 * dt);
      }

      spawnAccumulator += dt;
      const spawnInterval = reducedMotion ? 0.95 : 0.7;
      if (spawnAccumulator >= spawnInterval) {
        spawnAccumulator = 0;
        const roll = Math.random();
        const kind: CatchItemKind = roll < 0.2 ? "gold-star" : roll < 0.78 ? "star" : "acorn";
        const baseSpeed = kind === "gold-star" ? 42 : kind === "acorn" ? 36 : 31;
        itemsRef.current = [
          ...itemsRef.current,
          {
            id: nextIdRef.current++,
            x: 12 + Math.random() * 76,
            y: -4,
            speed: (baseSpeed + Math.random() * 10) * speedScale,
            kind,
          },
        ];
      }

      const surviving: FallingItem[] = [];
      let earnedThisFrame = 0;
      let caughtThisFrame = 0;
      let lastMessage: string | null = null;

      for (const item of itemsRef.current) {
        const nextY = item.y + item.speed * dt;
        const hitY = nextY >= BASKET_Y - 7 && nextY <= BASKET_Y + 6;
        const hitX = Math.abs(item.x - basketXRef.current) <= CATCH_HALF_WIDTH;

        if (hitY && hitX) {
          const pts = scoreForCatchItem(item.kind);
          if (pts > 0) {
            earnedThisFrame += pts;
            caughtThisFrame += 1;
            lastMessage = item.kind === "gold-star" ? "きんの星！ +30てん！" : "キャッチ！ +10てん";
          } else {
            lastMessage = "どんぐりだ！ つぎは星をねらおう";
          }
          continue;
        }

        if (nextY <= 104) {
          surviving.push({ ...item, y: nextY });
        }
      }

      itemsRef.current = surviving;
      setItems(surviving);

      if (earnedThisFrame > 0) {
        scoreRef.current += earnedThisFrame;
        caughtRef.current += caughtThisFrame;
        setScore(scoreRef.current);
        setCaughtCount(caughtRef.current);
      }
      if (lastMessage) setToast(lastMessage);

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearInterval(countdown);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const updatePointerX = (clientX: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setBasketClamped(pct);
  };

  return (
    <div className="minigame-play-area">
      <div className="minigame-hud" aria-live="polite">
        <div className="minigame-stat"><span>のこり時間</span><strong>{timeLeft}びょう</strong></div>
        <div className="minigame-stat"><span>スコア</span><strong>{score}てん</strong></div>
        <div className="minigame-stat"><span>あつめた星</span><strong>{caughtCount}こ</strong></div>
      </div>

      <p className="minigame-status" aria-live="polite">{toast}</p>

      <div
        ref={stageRef}
        className="catch-stage"
        role="application"
        aria-label="ほしぞらキャッチのあそび場。左右にドラッグまたは下のボタンでカゴをうごかせます"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          updatePointerX(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.buttons > 0 || event.pointerType === "touch") {
            updatePointerX(event.clientX);
          }
        }}
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={`catch-item catch-item-${item.kind}`}
            style={{ left: `${item.x}%`, top: `${item.y}%` }}
          >
            <ItemSvg kind={item.kind} />
          </div>
        ))}

        <div
          className="catch-basket"
          style={{ left: `${basketX}%`, top: `${BASKET_Y}%` }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 80 42" className="catch-basket-svg" aria-hidden="true" focusable="false">
            <path d="M8 10 H72 L62 36 Q60 40 54 40 H26 Q20 40 18 36 Z" fill="#d99345" stroke="#8a541a" strokeWidth="3" />
            <line x1="12" y1="20" x2="68" y2="20" stroke="#8a541a" strokeWidth="2.5" />
            <line x1="16" y1="30" x2="64" y2="30" stroke="#8a541a" strokeWidth="2.5" />
          </svg>
        </div>
      </div>

      <div className="catch-controls" role="group" aria-label="カゴをうごかすボタン">
        <button
          type="button"
          className="catch-move-btn"
          onPointerDown={() => { moveDirRef.current = -1; }}
          onPointerUp={() => { moveDirRef.current = 0; }}
          onPointerLeave={() => { moveDirRef.current = 0; }}
          onPointerCancel={() => { moveDirRef.current = 0; }}
          onClick={() => setBasketClamped(basketXRef.current - 12)}
        >
          ◀ ひだり
        </button>
        <button
          type="button"
          className="catch-move-btn"
          onPointerDown={() => { moveDirRef.current = 1; }}
          onPointerUp={() => { moveDirRef.current = 0; }}
          onPointerLeave={() => { moveDirRef.current = 0; }}
          onPointerCancel={() => { moveDirRef.current = 0; }}
          onClick={() => setBasketClamped(basketXRef.current + 12)}
        >
          みぎ ▶
        </button>
      </div>
    </div>
  );
}
