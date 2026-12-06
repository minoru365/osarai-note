import { useEffect, useRef, useState } from "react";
import { scoreForMoleHit, type MoleKind } from "../miniGames";

type Props = {
  onFinish: (score: number, summary: string) => void;
};

type HoleState = {
  active: boolean;
  kind: MoleKind;
  whacked: boolean;
  popupText: string;
};

const HOLE_COUNT = 9;
const DURATION_SECONDS = 25;

function createEmptyHoles(): HoleState[] {
  return Array.from({ length: HOLE_COUNT }, () => ({
    active: false,
    kind: "normal",
    whacked: false,
    popupText: "",
  }));
}

function MoleSvg({ golden }: { golden: boolean }) {
  return (
    <svg viewBox="0 0 80 80" className="mole-svg" aria-hidden="true" focusable="false">
      {golden && (
        <polygon
          points="40,4 44,14 55,14 46,20 49,30 40,24 31,30 34,20 25,14 36,14"
          fill="#f5b82e"
          stroke="#b7791f"
          strokeWidth="2"
        />
      )}
      <ellipse cx="40" cy="50" rx="26" ry="24" fill={golden ? "#e6a825" : "#8b6343"} />
      <ellipse cx="40" cy="56" rx="16" ry="13" fill={golden ? "#fce39c" : "#dfbfa0"} />
      <circle cx="30" cy="44" r="3.5" fill="#25332d" />
      <circle cx="50" cy="44" r="3.5" fill="#25332d" />
      <ellipse cx="40" cy="51" rx="5" ry="3.5" fill="#d96b6b" />
      <path d="M22 52 H12 M22 56 H13 M58 52 H68 M58 56 H67" stroke="#5c422d" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function WhackAMoleGame({ onFinish }: Props) {
  const [timeLeft, setTimeLeft] = useState(DURATION_SECONDS);
  const [score, setScore] = useState(0);
  const [hits, setHits] = useState(0);
  const [combo, setCombo] = useState(0);
  const [holes, setHoles] = useState<HoleState[]>(createEmptyHoles);
  const scoreRef = useRef(0);
  const hitsRef = useRef(0);
  const finishedRef = useRef(false);
  const holeTimersRef = useRef<Map<number, number>>(new Map());
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const countdown = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(countdown);
          if (!finishedRef.current) {
            finishedRef.current = true;
            window.setTimeout(() => {
              onFinishRef.current(scoreRef.current, `${hitsRef.current}ひき タップできたよ！`);
            }, 250);
          }
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const spawnIntervalMs = reducedMotion ? 850 : 620;

    const spawnMole = () => {
      if (finishedRef.current) return;
      setHoles((current) => {
        const inactiveIndices = current
          .map((hole, index) => (!hole.active ? index : -1))
          .filter((index) => index >= 0);
        if (inactiveIndices.length === 0) return current;
        const activeCount = HOLE_COUNT - inactiveIndices.length;
        if (activeCount >= 2) return current;

        const chosen = inactiveIndices[Math.floor(Math.random() * inactiveIndices.length)];
        const kind: MoleKind = Math.random() < 0.22 ? "golden" : "normal";
        const stayMs = reducedMotion
          ? 1400
          : kind === "golden" ? 950 : 1200;

        const existingTimer = holeTimersRef.current.get(chosen);
        if (existingTimer !== undefined) window.clearTimeout(existingTimer);

        const hideTimer = window.setTimeout(() => {
          setHoles((prev) => prev.map((hole, idx) => (
            idx === chosen ? { ...hole, active: false, whacked: false, popupText: "" } : hole
          )));
          holeTimersRef.current.delete(chosen);
        }, stayMs);
        holeTimersRef.current.set(chosen, hideTimer);

        return current.map((hole, idx) => (
          idx === chosen
            ? { active: true, kind, whacked: false, popupText: "" }
            : hole
        ));
      });
    };

    spawnMole();
    const spawner = window.setInterval(spawnMole, spawnIntervalMs);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(spawner);
      holeTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      holeTimersRef.current.clear();
    };
  }, []);

  const handleTap = (index: number) => {
    if (finishedRef.current) return;
    const hole = holes[index];
    if (!hole.active || hole.whacked) {
      setCombo(0);
      return;
    }

    const nextCombo = combo + 1;
    const earned = scoreForMoleHit(hole.kind, nextCombo);
    setCombo(nextCombo);
    setHits((current) => {
      const next = current + 1;
      hitsRef.current = next;
      return next;
    });
    setScore((current) => {
      const next = current + earned;
      scoreRef.current = next;
      return next;
    });

    const existingTimer = holeTimersRef.current.get(index);
    if (existingTimer !== undefined) window.clearTimeout(existingTimer);

    setHoles((current) => current.map((item, idx) => (
      idx === index
        ? { ...item, whacked: true, popupText: `+${earned}` }
        : item
    )));

    const clearTimer = window.setTimeout(() => {
      setHoles((prev) => prev.map((item, idx) => (
        idx === index ? { active: false, kind: "normal", whacked: false, popupText: "" } : item
      )));
      holeTimersRef.current.delete(index);
    }, 280);
    holeTimersRef.current.set(index, clearTimer);
  };

  return (
    <div className="minigame-play-area">
      <div className="minigame-hud" aria-live="polite">
        <div className="minigame-stat"><span>のこり時間</span><strong>{timeLeft}びょう</strong></div>
        <div className="minigame-stat"><span>スコア</span><strong>{score}てん</strong></div>
        <div className="minigame-stat"><span>れんぞく</span><strong>{combo}</strong></div>
      </div>

      <div className="mole-grid" role="group" aria-label="もぐらのあな">
        {holes.map((hole, index) => (
          <button
            key={index}
            type="button"
            className={`mole-hole ${hole.active ? "is-up" : ""} ${hole.kind === "golden" && hole.active ? "is-golden" : ""} ${hole.whacked ? "is-whacked" : ""}`}
            aria-label={hole.active ? (hole.kind === "golden" ? "きんのもぐら" : "もぐら") : `あな ${index + 1}`}
            onClick={() => handleTap(index)}
          >
            <span className="mole-pit" aria-hidden="true" />
            {hole.active && (
              <span className="mole-character">
                <MoleSvg golden={hole.kind === "golden"} />
              </span>
            )}
            {hole.popupText && <span className="mole-popup">{hole.popupText}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
