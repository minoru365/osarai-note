import { useCallback, useEffect, useState } from "react";
import { MINI_GAMES, getMiniGameInfo, type MiniGameInfo } from "./miniGames";
import { studyStorage } from "./storage/indexedDb";
import type { MiniGameId } from "./storage/schema";
import { WhackAMoleGame } from "./games/WhackAMoleGame";
import { MemoryMatchGame } from "./games/MemoryMatchGame";
import { ColorSequenceGame } from "./games/ColorSequenceGame";
import { StarCatchGame } from "./games/StarCatchGame";

type Props = {
  onBack: () => void;
  freeMode?: boolean;
  initialGameId?: MiniGameId;
};

type GameResult = {
  gameId: MiniGameId;
  score: number;
  summary: string;
  isNewRecord: boolean;
  bestScore: number;
};

export function MiniGamesHub({ onBack, freeMode = false, initialGameId }: Props) {
  const [points, setPoints] = useState<number | null>(freeMode ? 0 : null);
  const [highScores, setHighScores] = useState<Partial<Record<MiniGameId, number>>>({});
  const [activeGameId, setActiveGameId] = useState<MiniGameId | null>(freeMode && initialGameId ? initialGameId : null);
  const [playKey, setPlayKey] = useState(0);
  const [result, setResult] = useState<GameResult | null>(null);
  const [spending, setSpending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (freeMode) return undefined;
    let active = true;
    void Promise.all([
      studyStorage.getMotivationState(),
      studyStorage.getMiniGameScores(),
    ]).then(([motivation, scores]) => {
      if (!active) return;
      setPoints(motivation.pointsBalance);
      setHighScores(scores.highScores);
    }).catch(() => {
      if (!active) return;
      setError("ポイントを読み込めませんでした");
    });
    return () => { active = false; };
  }, [freeMode]);

  const startGame = async (game: MiniGameInfo) => {
    if (freeMode) {
      setError("");
      setResult(null);
      setActiveGameId(game.id);
      setPlayKey((current) => current + 1);
      return;
    }
    if (spending || points === null || points < game.cost) return;
    setSpending(true);
    setError("");
    try {
      const updated = await studyStorage.spendPoints(game.cost, new Date().toISOString());
      setPoints(updated.pointsBalance);
      setResult(null);
      setActiveGameId(game.id);
      setPlayKey((current) => current + 1);
    } catch (spendError: unknown) {
      setError(spendError instanceof Error ? spendError.message : "ポイントを使えませんでした");
    } finally {
      setSpending(false);
    }
  };

  const handleFinish = useCallback((gameId: MiniGameId, score: number, summary: string) => {
    setActiveGameId(null);
    if (freeMode) {
      setResult({
        gameId,
        score,
        summary,
        isNewRecord: false,
        bestScore: score,
      });
      return;
    }
    void studyStorage.saveMiniGameScore(gameId, score, new Date().toISOString())
      .then(({ scores, isNewRecord }) => {
        setHighScores(scores.highScores);
        setResult({
          gameId,
          score,
          summary,
          isNewRecord,
          bestScore: scores.highScores[gameId] ?? score,
        });
      })
      .catch(() => {
        setResult({
          gameId,
          score,
          summary,
          isNewRecord: false,
          bestScore: score,
        });
      });
  }, [freeMode]);

  const activeGame = activeGameId ? getMiniGameInfo(activeGameId) : null;
  const resultGame = result ? getMiniGameInfo(result.gameId) : null;
  const backLabel = freeMode ? "保護者設定へ戻る" : "ホームへ戻る";

  return (
    <div className="app-shell minigames-shell">
      <header className="topbar">
        <button className="brand brand-button" type="button" onClick={onBack}>
          <span className="brand-mark">学</span><span>おさらいノート</span>
        </button>
        <div className="spike-label">{activeGame ? activeGame.title : "ミニゲーム"}</div>
        <div className="header-nav">
          {activeGame && (
            <button
              className="header-action"
              type="button"
              onClick={() => setActiveGameId(null)}
            >
              ゲームをえらぶ
            </button>
          )}
          <button className="header-action" type="button" onClick={onBack}>{backLabel}</button>
        </div>
      </header>

      <main className="minigames-workspace">
        {activeGame ? (
          <section className="minigame-stage-card" aria-label={activeGame.title}>
            <div className="minigame-stage-header">
              <div>
                <p className="eyebrow">{activeGame.badge}</p>
                <h1>{activeGame.title}</h1>
              </div>
              <span className="minigame-points-pill">
                {freeMode ? "保護者確認モード（無料）" : `のこり ${points ?? 0} ポイント`}
              </span>
            </div>

            {activeGame.id === "whack-a-mole" && (
              <WhackAMoleGame
                key={playKey}
                onFinish={(score, summary) => handleFinish("whack-a-mole", score, summary)}
              />
            )}
            {activeGame.id === "memory-match" && (
              <MemoryMatchGame
                key={playKey}
                onFinish={(score, summary) => handleFinish("memory-match", score, summary)}
              />
            )}
            {activeGame.id === "color-sequence" && (
              <ColorSequenceGame
                key={playKey}
                onFinish={(score, summary) => handleFinish("color-sequence", score, summary)}
              />
            )}
            {activeGame.id === "star-catch" && (
              <StarCatchGame
                key={playKey}
                onFinish={(score, summary) => handleFinish("star-catch", score, summary)}
              />
            )}
          </section>
        ) : result && resultGame ? (
          <section className="minigame-result-card" aria-labelledby="minigame-result-heading">
            <p className="eyebrow">{resultGame.title}</p>
            <h1 id="minigame-result-heading">おつかれさま！</h1>
            {result.isNewRecord && (
              <span className="minigame-record-badge">すごい！ 新きろく！</span>
            )}
            <div className="minigame-result-score">
              <strong>{result.score}</strong>
              <span>{resultGame.scoreUnit}</span>
            </div>
            <p className="minigame-result-summary">{result.summary}</p>
            <div className="minigame-result-meta">
              {freeMode ? (
                <span>保護者確認モード（ポイント消費・記録保存なし）</span>
              ) : (
                <>
                  <span>ベストきろく：<strong>{result.bestScore}{resultGame.scoreUnit}</strong></span>
                  <span>のこりポイント：<strong>{points ?? 0}</strong></span>
                </>
              )}
            </div>
            {error && <p className="minigame-error" role="alert">{error}</p>}
            <div className="minigame-result-actions">
              <button
                type="button"
                className="minigame-play-btn"
                disabled={!freeMode && (spending || points === null || points < resultGame.cost)}
                onClick={() => void startGame(resultGame)}
              >
                {freeMode
                  ? "もういちどためす（無料）"
                  : points !== null && points < resultGame.cost
                    ? `あと${resultGame.cost - points}ポイントであそべるよ`
                    : `もういちどあそぶ（${resultGame.cost}ポイント）`}
              </button>
              <button
                type="button"
                className="minigame-secondary-btn"
                onClick={() => setResult(null)}
              >
                ほかのゲームをえらぶ
              </button>
              <button
                type="button"
                className="minigame-secondary-btn"
                onClick={onBack}
              >
                {backLabel}
              </button>
            </div>
          </section>
        ) : (
          <section className="minigames-hub-panel" aria-labelledby="minigames-hub-heading">
            <div className="minigames-hub-header">
              <div>
                <p className="eyebrow">{freeMode ? "保護者確認モード" : "ごほうびコーナー"}</p>
                <h1 id="minigames-hub-heading">{freeMode ? "ミニゲーム確認（無料）" : "ポイントでミニゲーム"}</h1>
                <p className="minigames-hub-note">
                  {freeMode
                    ? "ポイントを使わずに各ゲームの動きを確かめられます（ハイスコアは保存されません）。"
                    : "おさらいでためたポイントを使ってあそべるよ！"}
                </p>
              </div>
              {!freeMode && (
                <div className="minigames-balance-box" aria-live="polite">
                  <span>いまのポイント</span>
                  <strong>{points === null ? "…" : `${points}ポイント`}</strong>
                </div>
              )}
            </div>

            {error && <p className="minigame-error" role="alert">{error}</p>}

            <div className="minigames-grid">
              {MINI_GAMES.map((game) => {
                const best = highScores[game.id];
                const canAfford = freeMode || (points !== null && points >= game.cost);
                const shortage = points === null ? 0 : Math.max(0, game.cost - points);
                return (
                  <article className="minigame-card" key={game.id}>
                    <div className="minigame-card-top">
                      <span className="minigame-badge">{game.badge}</span>
                      <span className="minigame-cost">{freeMode ? "無料（確認用）" : `${game.cost}ポイント`}</span>
                    </div>
                    <h2>{game.title}</h2>
                    <p className="minigame-tagline">{game.tagline}</p>
                    <p className="minigame-description">{game.description}</p>
                    {!freeMode && (
                      <p className="minigame-best">
                        {best !== undefined
                          ? `ベストきろく：${best}${game.scoreUnit}`
                          : "まだ あそんでいないよ"}
                      </p>
                    )}
                    <button
                      type="button"
                      className="minigame-play-btn"
                      disabled={spending || !canAfford}
                      onClick={() => void startGame(game)}
                    >
                      {freeMode
                        ? "無料でためす"
                        : canAfford
                          ? `あそぶ（${game.cost}ポイント）`
                          : points === null
                            ? "読み込み中…"
                            : `あと${shortage}ポイントで あそべるよ`}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
