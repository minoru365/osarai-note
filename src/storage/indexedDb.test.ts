import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { StudyStorage, openStudyDatabase } from "./indexedDb";
import { createEmptyKanjiSkillStats, STORE_NAMES, STUDY_DB_VERSION, type MotivationState, type StudyAttempt } from "./schema";

const attempt: StudyAttempt = {
  id: "attempt-1",
  sessionId: "session-1",
  questionId: "kanji-writing-植物",
  subject: "kanji",
  mode: "writing",
  answer: "植物",
  correct: true,
  mistakes: 1,
  usedGuide: false,
  answeredAt: "2026-08-13T10:00:00.000Z",
  characterResults: [
    { character: "植", mistakes: 1, usedGuide: false },
    { character: "物", mistakes: 0, usedGuide: false },
  ],
};

describe("StudyStorage", () => {
  let factory: IDBFactory;
  let storage: StudyStorage;

  beforeEach(() => {
    factory = new IDBFactory();
    storage = new StudyStorage(factory, "study-support-test");
  });

  it("初回起動で必要なストアと回答索引を作る", async () => {
    const database = await openStudyDatabase(factory, "schema-test");

    expect(Array.from(database.objectStoreNames)).toEqual(
      expect.arrayContaining(Object.values(STORE_NAMES)),
    );

    const transaction = database.transaction(STORE_NAMES.attempts, "readonly");
    expect(Array.from(transaction.objectStore(STORE_NAMES.attempts).indexNames)).toEqual([
      "answeredAt",
      "questionId",
      "sessionId",
    ]);
    database.close();
  });

  it("回答を保存して日時順に読み出す", async () => {
    await storage.saveAttempt(attempt);
    await storage.saveAttempt({
      ...attempt,
      id: "attempt-2",
      answeredAt: "2026-08-13T11:00:00.000Z",
    });

    expect(await storage.getAttempt("attempt-1")).toEqual(attempt);
    expect((await storage.listAttempts()).map((item) => item.id)).toEqual([
      "attempt-1",
      "attempt-2",
    ]);
  });

  it("同じIDと内容の再保存を重複させない", async () => {
    expect(await storage.saveAttempt(attempt)).toBe("added");
    expect(await storage.saveAttempt(attempt)).toBe("duplicate");
    expect(await storage.listAttempts()).toHaveLength(1);
  });

  it("同じIDを異なる回答で上書きしない", async () => {
    await storage.saveAttempt(attempt);

    await expect(
      storage.saveAttempt({ ...attempt, mistakes: 9 }),
    ).rejects.toThrow("別の内容です");
    expect(await storage.getAttempt(attempt.id)).toEqual(attempt);
  });

  it("生の筆跡や筆圧など保存対象外の項目を拒否する", async () => {
    const unsafeAttempt = { ...attempt, pressure: [0.2, 0.8] } as StudyAttempt;

    await expect(storage.saveAttempt(unsafeAttempt)).rejects.toThrow("保存対象外");
    expect(await storage.listAttempts()).toEqual([]);
  });

  it("履修状態と設定は同じキーの最新値へ更新する", async () => {
    const initialState = {
      kanji: "植",
      learned: false,
      reading: createEmptyKanjiSkillStats(),
      writing: createEmptyKanjiSkillStats(),
      updatedAt: "2026-08-13T10:00:00.000Z",
    };
    await storage.saveKanjiState(initialState);
    await storage.saveKanjiState({
      ...initialState,
      learned: true,
      updatedAt: "2026-08-13T11:00:00.000Z",
    });
    await storage.saveSettings({
      id: "app",
      dailyQuestionCount: 10,
      updatedAt: "2026-08-13T11:00:00.000Z",
    });

    expect(await storage.getKanjiState("植")).toMatchObject({ learned: true });
    expect(await storage.getSettings()).toMatchObject({ dailyQuestionCount: 10 });
    expect(await storage.listAttempts()).toEqual([]);
  });

  it("複数の履修状態を1回の操作で保存する", async () => {
    await storage.saveKanjiStates([
      {
        kanji: "植",
        learned: true,
        reading: createEmptyKanjiSkillStats(),
        writing: createEmptyKanjiSkillStats(),
        updatedAt: "2026-08-13T10:00:00.000Z",
      },
      {
        kanji: "物",
        learned: false,
        reading: createEmptyKanjiSkillStats(),
        writing: createEmptyKanjiSkillStats(),
        updatedAt: "2026-08-13T10:00:00.000Z",
      },
    ]);

    expect(await storage.listKanjiStates()).toHaveLength(2);
    expect(await storage.getKanjiState("物")).toMatchObject({ learned: false });
  });

  it("v1の回答と履修状態を保持してv2へ移行する", async () => {
    const name = "migration-test";
    await new Promise<void>((resolve, reject) => {
      const request = factory.open(name, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        database.createObjectStore(STORE_NAMES.attempts, { keyPath: "id" });
        database.createObjectStore(STORE_NAMES.kanjiStates, { keyPath: "kanji" });
        database.createObjectStore(STORE_NAMES.customQuestions, { keyPath: "id" });
        database.createObjectStore(STORE_NAMES.sessions, { keyPath: "id" });
        database.createObjectStore(STORE_NAMES.settings, { keyPath: "id" });
        request.transaction?.objectStore(STORE_NAMES.attempts).add(attempt);
        request.transaction?.objectStore(STORE_NAMES.kanjiStates).add({
          kanji: "植",
          learned: false,
          readingMastery: 3,
          writingMastery: 2,
          nextReviewAt: "2026-08-14T00:00:00.000Z",
          updatedAt: "2026-08-13T10:00:00.000Z",
        });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

    const database = await openStudyDatabase(factory, name);
    expect(database.version).toBe(STUDY_DB_VERSION);
    const transaction = database.transaction(
      [STORE_NAMES.attempts, STORE_NAMES.kanjiStates, STORE_NAMES.sessions],
      "readonly",
    );
    const migratedAttempt = await new Promise<StudyAttempt>((resolve, reject) => {
      const request = transaction.objectStore(STORE_NAMES.attempts).get(attempt.id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const migratedState = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const request = transaction.objectStore(STORE_NAMES.kanjiStates).get("植");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    expect(migratedAttempt).toEqual(attempt);
    expect(migratedState).toMatchObject({
      kanji: "植",
      learned: false,
      readingMastery: 3,
      writingMastery: 2,
      reading: { weakness: 0, presentations: 0 },
      writing: { weakness: 0, presentations: 0 },
    });
    expect(Array.from(transaction.objectStore(STORE_NAMES.sessions).indexNames)).toEqual([
      "localDate",
      "localDateMode",
    ]);
    expect(database.objectStoreNames.contains(STORE_NAMES.motivation)).toBe(true);
    database.close();
  });

  it("同じ当日セッションは冪等に作成し、別内容で上書きしない", async () => {
    const dailySession = createSession("reading", ["question-1"]);

    expect(await storage.createDailySession(dailySession)).toBe("added");
    expect(await storage.createDailySession(dailySession)).toBe("duplicate");
    await expect(storage.createDailySession({ ...dailySession, batchNumber: 2 })).rejects.toThrow("別の内容");
    expect(await storage.getDailySession(dailySession.id)).toEqual(dailySession);
  });

  it("読みの最初の誤答を全対象漢字へ一度だけ加算し、正解で相殺しない", async () => {
    const dailySession = createSession("reading", ["kanji-reading-植物"]);
    await storage.createDailySession(dailySession);
    const wrong = createSessionAttempt({
      id: "reading-wrong-1",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-植物",
      mode: "reading",
      answer: "しょくもの",
      correct: false,
      mistakes: 1,
      firstTryCorrect: false,
      targetKanji: ["植", "物"],
    });

    expect(await storage.recordKanjiSessionAttempt(wrong)).toBe("added");
    expect(await storage.recordKanjiSessionAttempt(wrong)).toBe("duplicate");
    await storage.recordKanjiSessionAttempt({
      ...wrong,
      id: "reading-correct-1",
      answer: "しょくぶつ",
      correct: true,
      mistakes: 0,
      answeredAt: "2026-08-14T10:01:00.000Z",
    });

    expect(await storage.getKanjiState("植")).toMatchObject({
      reading: { weakness: 1, presentations: 1, mistakePresentations: 1, firstTryCorrect: 0 },
    });
    expect(await storage.getKanjiState("物")).toMatchObject({
      reading: { weakness: 1, presentations: 1, mistakePresentations: 1, firstTryCorrect: 0 },
    });
    expect(await storage.listAttempts()).toHaveLength(2);
    expect(await storage.getDailySession(dailySession.id)).toMatchObject({
      currentIndex: 1,
      completedAt: "2026-08-14T10:01:00.000Z",
      items: [{ status: "completed", mistakeCount: 1 }],
    });
  });

  it("初回正解で読み苦手度を下限0まで減らす", async () => {
    await storage.saveKanjiState(createKanjiState("葉", true, 1, 0));
    const dailySession = createSession("reading", ["kanji-reading-葉"]);
    await storage.createDailySession(dailySession);

    await storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "reading-clean-1",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-葉",
      mode: "reading",
      answer: "は",
      correct: true,
      mistakes: 0,
      firstTryCorrect: true,
      targetKanji: ["葉"],
    }));

    expect(await storage.getKanjiState("葉")).toMatchObject({
      reading: { weakness: 0, presentations: 1, firstTryCorrect: 1 },
    });
  });

  it("読みの分からないを未知として一度だけ記録し、後の正解で相殺しない", async () => {
    const dailySession = createSession("reading", ["kanji-reading-暗"]);
    await storage.createDailySession(dailySession);
    await storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "reading-unknown",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-暗",
      mode: "reading",
      answer: "",
      correct: false,
      mistakes: 1,
      usedGuide: true,
      firstTryCorrect: false,
      targetKanji: ["暗"],
    }));
    await storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "reading-after-guide",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-暗",
      mode: "reading",
      answer: "くら",
      correct: true,
      mistakes: 0,
      usedGuide: true,
      firstTryCorrect: false,
      targetKanji: ["暗"],
      answeredAt: "2026-08-14T10:01:00.000Z",
    }));

    expect(await storage.getKanjiState("暗")).toMatchObject({
      reading: { presentations: 1, mistakePresentations: 1, weakness: 1, unknownCount: 1 },
    });
    expect(await storage.getDailySession(dailySession.id)).toMatchObject({
      currentIndex: 1,
      items: [{ status: "completed", mistakeCount: 1, usedGuide: true, unknownKanji: ["暗"] }],
    });
  });

  it("書き問題は文字別結果だけを各漢字へ反映する", async () => {
    const dailySession = createSession("writing", ["kanji-writing-植物"]);
    await storage.createDailySession(dailySession);

    await storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "writing-result-1",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-writing-植物",
      mode: "writing",
      answer: "植物",
      correct: true,
      mistakes: 2,
      usedGuide: true,
      firstTryCorrect: false,
      targetKanji: ["植", "物"],
      characterResults: [
        { character: "植", mistakes: 2, usedGuide: true },
        { character: "物", mistakes: 0, usedGuide: false },
      ],
    }));

    expect(await storage.getKanjiState("植")).toMatchObject({
      writing: { weakness: 1, mistakePresentations: 1, unknownCount: 1, strokeMistakes: 2 },
    });
    expect(await storage.getKanjiState("物")).toMatchObject({
      writing: { weakness: 0, firstTryCorrect: 1, strokeMistakes: 0 },
    });
  });

  it("順番外の回答が失敗した場合は回答・進捗・集計を一切変更しない", async () => {
    const dailySession = createSession("reading", ["question-1", "question-2"]);
    await storage.createDailySession(dailySession);

    await expect(storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "out-of-order",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[1].id,
      questionId: "question-2",
      mode: "reading",
      answer: "もの",
      correct: true,
      mistakes: 0,
      firstTryCorrect: true,
      targetKanji: ["物"],
    }))).rejects.toThrow("現在の問題ではありません");

    expect(await storage.listAttempts()).toEqual([]);
    expect(await storage.getKanjiState("物")).toBeUndefined();
    expect(await storage.getDailySession(dailySession.id)).toEqual(dailySession);
  });

  it("同じ回答IDの別内容を拒否し、既存の進捗と集計を維持する", async () => {
    const dailySession = createSession("reading", ["kanji-reading-葉"]);
    await storage.createDailySession(dailySession);
    const wrong = createSessionAttempt({
      id: "conflicting-attempt",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-葉",
      mode: "reading",
      answer: "ば",
      correct: false,
      mistakes: 1,
      firstTryCorrect: false,
      targetKanji: ["葉"],
    });
    await storage.recordKanjiSessionAttempt(wrong);
    const stateBefore = await storage.getKanjiState("葉");
    const sessionBefore = await storage.getDailySession(dailySession.id);

    await expect(storage.recordKanjiSessionAttempt({ ...wrong, answer: "ぱ" })).rejects.toThrow("別の内容");

    expect(await storage.listAttempts()).toEqual([wrong]);
    expect(await storage.getKanjiState("葉")).toEqual(stateBefore);
    expect(await storage.getDailySession(dailySession.id)).toEqual(sessionBefore);
  });

  it("苦手度を上限10より増やさない", async () => {
    await storage.saveKanjiState(createKanjiState("葉", true, 10, 0));
    const dailySession = createSession("reading", ["kanji-reading-葉"]);
    await storage.createDailySession(dailySession);

    await storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "reading-at-cap",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-葉",
      mode: "reading",
      answer: "ば",
      correct: false,
      mistakes: 1,
      firstTryCorrect: false,
      targetKanji: ["葉"],
    }));

    expect(await storage.getKanjiState("葉")).toMatchObject({ reading: { weakness: 10 } });
  });

  it("自由練習の結果を今日のセッションを作らず苦手度へ反映する", async () => {
    const attempt = createFreePracticeAttempt({
      id: "free-reading-1",
      questionId: "kanji-reading-dark",
      answer: "くらい",
      mistakes: 1,
      firstTryCorrect: false,
      usedGuide: true,
      targetKanji: ["暗"],
    });
    expect(await storage.recordKanjiFreePracticeAttempt(attempt)).toBe("added");
    expect(await storage.recordKanjiFreePracticeAttempt(attempt)).toBe("duplicate");
    expect(await storage.listDailySessions("2026-08-14")).toEqual([]);
    expect(await storage.listAttempts()).toEqual([attempt]);
    expect(await storage.getKanjiState("暗")).toMatchObject({
      reading: { presentations: 1, mistakePresentations: 1, weakness: 1, unknownCount: 1 },
    });
  });

  it("自由練習は未履修漢字を回答確定時にも拒否し全更新を戻す", async () => {
    await storage.saveKanjiState(createKanjiState("暗", false, 0, 0));
    const before = await storage.getKanjiState("暗");
    await expect(storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({
      id: "free-unlearned",
      questionId: "kanji-reading-dark",
      answer: "くらい",
      targetKanji: ["暗"],
    }))).rejects.toThrow("未履修");
    expect(await storage.listAttempts()).toEqual([]);
    expect(await storage.getKanjiState("暗")).toEqual(before);
  });

  it("自由練習で同じ回答IDの別内容を拒否し二重計上しない", async () => {
    const attempt = createFreePracticeAttempt({ id: "free-conflict" });
    await storage.recordKanjiFreePracticeAttempt(attempt);
    const before = await storage.getKanjiState("葉");
    await expect(storage.recordKanjiFreePracticeAttempt({ ...attempt, answer: "ば" })).rejects.toThrow("別の内容");
    expect(await storage.getKanjiState("葉")).toEqual(before);
    expect(await storage.listAttempts()).toHaveLength(1);
  });

  it("教科を持たない既存の当日セッションを漢字として読み出す", async () => {
    const legacy = { ...createSession("reading", ["kanji-reading-葉"]), id: "2026-08-14:reading:1" };
    delete (legacy as { subject?: unknown }).subject;
    await seedSession(factory, "study-support-test", legacy);

    expect(await storage.getDailySession(legacy.id)).toMatchObject({ subject: "kanji" });
    expect(await storage.listDailySessions("2026-08-14", "kanji")).toHaveLength(1);
  });

  it("当日セッション一覧を教科で絞る", async () => {
    await storage.createDailySession(createSession("reading", ["kanji-reading-葉"]));

    expect(await storage.listDailySessions("2026-08-14", "kanji")).toHaveLength(1);
    expect(await storage.listDailySessions("2026-08-14", "units")).toEqual([]);
    expect(await storage.listDailySessions("2026-08-14", "kanji", "writing")).toEqual([]);
  });

  it("教科が不正な当日セッションを拒否する", async () => {
    await expect(storage.createDailySession({
      ...createSession("reading", ["kanji-reading-葉"]),
      subject: "algebra",
    } as never)).rejects.toThrow("教科が不正");
  });

  it("単位の回答を集計・進捗・ポイントへ原子的に反映する", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);

    expect(await storage.recordUnitSessionAttempt(createUnitAttempt({
      id: "unit-1",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
      answer: "3000",
      correct: true,
      firstTryCorrect: true,
    }))).toBe("added");

    expect(await storage.getUnitState("length:conversion")).toMatchObject({
      presentations: 1,
      firstTryCorrect: 1,
      mistakePresentations: 0,
      weakness: 0,
    });
    expect(await storage.getDailySession(session.id)).toMatchObject({
      subject: "units",
      currentIndex: 1,
      items: [{ status: "completed", counted: true }],
    });
    expect(await storage.getMotivationState()).toMatchObject({ pointsBalance: 1 });
  });

  it("単位の誤答は1回だけ苦手度へ加算し、その後の正解で相殺しない", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);
    const wrong = createUnitAttempt({
      id: "unit-wrong",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
      answer: "300",
      correct: false,
      firstTryCorrect: false,
    });

    await storage.recordUnitSessionAttempt(wrong);
    await storage.recordUnitSessionAttempt({
      ...wrong,
      id: "unit-right",
      answer: "3000",
      correct: true,
      answeredAt: "2026-08-14T10:02:00.000Z",
    });

    expect(await storage.getUnitState("length:conversion")).toMatchObject({
      presentations: 1,
      mistakePresentations: 1,
      firstTryCorrect: 0,
      weakness: 1,
    });
    // Only the completed question earns a point; the retry remains a learning
    // event but cannot turn one displayed problem into two points.
    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 1,
      lastAnsweredAt: "2026-08-14T10:02:00.000Z",
    });
  });

  it("2回目以降に押した単位の「分からない」も未知として一度だけ数える", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);
    const base = {
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
    };

    await storage.recordUnitSessionAttempt(createUnitAttempt({
      ...base, id: "unit-miss", answer: "300", correct: false, firstTryCorrect: false,
    }));
    await storage.recordUnitSessionAttempt(createUnitAttempt({
      ...base,
      id: "unit-unknown",
      answer: "300",
      correct: false,
      firstTryCorrect: false,
      usedGuide: true,
      answeredAt: "2026-08-14T10:02:00.000Z",
    }));
    await storage.recordUnitSessionAttempt(createUnitAttempt({
      ...base,
      id: "unit-unknown-again",
      answer: "300",
      correct: false,
      firstTryCorrect: false,
      usedGuide: true,
      answeredAt: "2026-08-14T10:03:00.000Z",
    }));

    expect(await storage.getUnitState("length:conversion")).toMatchObject({
      presentations: 1,
      unknownCount: 1,
      weakness: 1,
    });
  });

  it("単位の回答が漢字の集計とホームの漢字当日集計に混ざらない", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);
    await storage.recordUnitSessionAttempt(createUnitAttempt({
      id: "unit-isolated",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
    }));

    expect(await storage.listKanjiStates()).toEqual([]);
    expect(await storage.listDailySessions("2026-08-14", "kanji")).toEqual([]);
    expect(await storage.listDailySessions("2026-08-14", "units")).toHaveLength(1);
  });

  it("漢字の回答保存で単位セッションを更新しない", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);

    await expect(storage.recordKanjiSessionAttempt(createSessionAttempt({
      id: "kanji-into-units",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
      correct: true,
      firstTryCorrect: true,
    }))).rejects.toThrow("漢字以外の当日セッション");
    expect(await storage.listAttempts()).toEqual([]);
  });

  it("単位の回答で同じ回答IDの別内容を拒否し二重計上しない", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);
    const attempt = createUnitAttempt({
      id: "unit-conflict",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
    });

    expect(await storage.recordUnitSessionAttempt(attempt)).toBe("added");
    expect(await storage.recordUnitSessionAttempt(attempt)).toBe("duplicate");
    await expect(storage.recordUnitSessionAttempt({ ...attempt, answer: "9" }))
      .rejects.toThrow("別の内容です");
    expect(await storage.getMotivationState()).toMatchObject({ pointsBalance: 1 });
  });

  it("集計キーが当日セッションと違う単位回答を拒否する", async () => {
    const session = createUnitSession(["units-conv-1"]);
    await storage.createDailySession(session);

    await expect(storage.recordUnitSessionAttempt(createUnitAttempt({
      id: "unit-key-mismatch",
      sessionId: session.id,
      sessionItemId: session.items[0].id,
      questionId: "units-conv-1",
      unitStateKey: "weight:conversion",
    }))).rejects.toThrow("集計キーが当日セッションと一致しません");
    expect(await storage.listUnitStates()).toEqual([]);
  });

  it("未保存の状態ではポイント0・最初のペットの初期状態を返す", async () => {
    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 0,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 0,
      completedPets: [],
      lastAnsweredAt: null,
    });
  });

  it("当日セッションは問題の完了時にだけ1問1ポイントを加算する", async () => {
    const dailySession = createSession("reading", ["kanji-reading-葉"]);
    await storage.createDailySession(dailySession);
    const wrong = createSessionAttempt({
      id: "reading-points-1",
      sessionId: dailySession.id,
      sessionItemId: dailySession.items[0].id,
      questionId: "kanji-reading-葉",
      mode: "reading",
      answer: "は",
      correct: false,
      mistakes: 1,
      firstTryCorrect: false,
      targetKanji: ["葉"],
      answeredAt: "2026-08-14T10:00:30.000Z",
    });
    await storage.recordKanjiSessionAttempt(wrong);
    expect(await storage.getMotivationState()).toMatchObject({ pointsBalance: 0, lastAnsweredAt: null });

    await storage.recordKanjiSessionAttempt({
      ...wrong,
      id: "reading-points-2",
      answer: "は",
      correct: true,
      mistakes: 1,
      firstTryCorrect: false,
      answeredAt: "2026-08-14T10:01:30.000Z",
    });

    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 1,
      lastAnsweredAt: "2026-08-14T10:01:30.000Z",
    });
  });

  it("同じ回答IDの重複保存ではポイントを二重加算しない", async () => {
    const attempt = createFreePracticeAttempt({ id: "free-points-dup" });
    expect(await storage.recordKanjiFreePracticeAttempt(attempt)).toBe("added");
    expect(await storage.recordKanjiFreePracticeAttempt(attempt)).toBe("duplicate");

    expect(await storage.getMotivationState()).toMatchObject({ pointsBalance: 1 });
  });

  it("自由練習の回答でもポイントを加算する", async () => {
    await storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({ id: "free-points-1" }));

    expect(await storage.getMotivationState()).toMatchObject({ pointsBalance: 1 });
  });

  it("遅れて届いた古い回答日時で最終回答日時を巻き戻さない", async () => {
    await storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({
      id: "free-time-new",
      answeredAt: "2026-08-14T10:02:00.000Z",
    }));
    await storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({
      id: "free-time-old",
      answeredAt: "2026-08-14T10:01:00.000Z",
    }));

    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 2,
      lastAnsweredAt: "2026-08-14T10:02:00.000Z",
    });
  });

  it("エサをあげるとポイントを消費し育成ポイントが増える", async () => {
    await storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({ id: "free-feed-1" }));
    await storage.recordKanjiFreePracticeAttempt(createFreePracticeAttempt({
      id: "free-feed-2",
      answeredAt: "2026-08-14T10:02:00.000Z",
    }));

    const state = await storage.feedPet(1, "2026-08-14T10:03:00.000Z");

    expect(state).toMatchObject({
      pointsBalance: 1,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 1,
    });
  });

  it("ポイントが足りないとエサをあげられない", async () => {
    await expect(storage.feedPet(1, "2026-08-14T10:03:00.000Z")).rejects.toThrow("ポイントが足りません");
  });

  it("1匹分のポイントを満たすと次のペットへ切り替わる", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 5,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 495,
      completedPets: [],
      lastAnsweredAt: "2026-08-14T10:00:00.000Z",
      updatedAt: "2026-08-14T10:00:00.000Z",
    });

    const state = await storage.feedPet(5, "2026-08-14T11:00:00.000Z");

    expect(state.pointsBalance).toBe(0);
    expect(state.activePetInvestedPoints).toBe(0);
    expect(state.activePetSpecies).toBe("usagi");
    expect(state.completedPets).toEqual([{ species: "hiyoko", completedAt: "2026-08-14T11:00:00.000Z" }]);
  });

  it("次のエサで上限を超える場合はポイントを消費しない", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 5,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 498,
      completedPets: [],
      lastAnsweredAt: "2026-08-14T10:00:00.000Z",
      updatedAt: "2026-08-14T10:00:00.000Z",
    });

    await expect(storage.feedPet(5, "2026-08-14T11:00:00.000Z")).rejects.toThrow("このエサは大きすぎます");
    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 5,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 498,
    });
  });

  it("旧2匹完了状態は読み出し時にきつね育成へつながる", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 7,
      activePetSpecies: null,
      activePetInvestedPoints: 0,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "usagi", completedAt: "2026-08-14T10:30:00.000Z" },
      ],
      lastAnsweredAt: "2026-08-14T10:30:00.000Z",
      updatedAt: "2026-08-14T10:30:00.000Z",
    });

    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 7,
      activePetSpecies: "kitsune",
      activePetInvestedPoints: 0,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "usagi", completedAt: "2026-08-14T10:30:00.000Z" },
      ],
    });
  });

  it("きつねが500ポイントに達するとライオン育成へ切り替わり残高を保持する", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 5,
      activePetSpecies: "kitsune",
      activePetInvestedPoints: 495,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "usagi", completedAt: "2026-08-14T10:30:00.000Z" },
      ],
      lastAnsweredAt: "2026-08-14T10:30:00.000Z",
      updatedAt: "2026-08-14T10:30:00.000Z",
    });

    const state = await storage.feedPet(5, "2026-08-14T11:00:00.000Z");
    expect(state).toMatchObject({ pointsBalance: 0, activePetSpecies: "lion", activePetInvestedPoints: 0 });
    expect(state.completedPets).toHaveLength(3);
    expect(state.completedPets[2].species).toBe("kitsune");
  });

  it("旧3匹完了状態は読み出し時にライオン育成へ正規化される", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 10,
      activePetSpecies: null,
      activePetInvestedPoints: 0,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "usagi", completedAt: "2026-08-14T10:30:00.000Z" },
        { species: "kitsune", completedAt: "2026-08-14T11:00:00.000Z" },
      ],
      lastAnsweredAt: "2026-08-14T11:00:00.000Z",
      updatedAt: "2026-08-14T11:00:00.000Z",
    });

    expect(await storage.getMotivationState()).toMatchObject({
      pointsBalance: 10,
      activePetSpecies: "lion",
      activePetInvestedPoints: 0,
    });
  });

  it("7匹とも育て終えるとこれ以上エサをあげられない", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 5,
      activePetSpecies: null,
      activePetInvestedPoints: 0,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "usagi", completedAt: "2026-08-14T10:30:00.000Z" },
        { species: "kitsune", completedAt: "2026-08-14T11:00:00.000Z" },
        { species: "lion", completedAt: "2026-08-15T10:00:00.000Z" },
        { species: "penguin", completedAt: "2026-08-16T10:00:00.000Z" },
        { species: "panda", completedAt: "2026-08-17T10:00:00.000Z" },
        { species: "kuma", completedAt: "2026-08-18T10:00:00.000Z" },
      ],
      lastAnsweredAt: "2026-08-18T10:00:00.000Z",
      updatedAt: "2026-08-18T10:00:00.000Z",
    });

    await expect(storage.feedPet(1, "2026-08-18T11:00:00.000Z")).rejects.toThrow("これ以上育てられるペットがいません");
  });

  it("順序違反や重複を含む育成状態を復元時に拒否する", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 1,
      activePetSpecies: "kitsune",
      activePetInvestedPoints: 0,
      completedPets: [
        { species: "hiyoko", completedAt: "2026-08-14T10:00:00.000Z" },
        { species: "hiyoko", completedAt: "2026-08-14T10:30:00.000Z" },
      ],
      lastAnsweredAt: null,
      updatedAt: "2026-08-14T10:30:00.000Z",
    });

    await expect(storage.getMotivationState()).rejects.toThrow("順序が不正");
  });

  it("ミニゲーム用にポイントを消費でき、残高不足や不正な値は拒否する", async () => {
    await seedMotivationState(factory, "study-support-test", {
      id: "app",
      pointsBalance: 5,
      activePetSpecies: "hiyoko",
      activePetInvestedPoints: 10,
      completedPets: [],
      lastAnsweredAt: "2026-08-14T10:00:00.000Z",
      updatedAt: "2026-08-14T10:00:00.000Z",
    });

    const afterSpend = await storage.spendPoints(3, "2026-08-14T11:00:00.000Z");
    expect(afterSpend.pointsBalance).toBe(2);
    expect(afterSpend.activePetInvestedPoints).toBe(10);

    await expect(storage.spendPoints(3, "2026-08-14T11:01:00.000Z")).rejects.toThrow("ポイントが足りません");
    await expect(storage.spendPoints(0, "2026-08-14T11:01:00.000Z")).rejects.toThrow("消費ポイントが不正");

    const unchanged = await storage.getMotivationState();
    expect(unchanged.pointsBalance).toBe(2);
  });

  it("ミニゲームのハイスコアは更新時のみ保存し、バックアップ往復でも保持する", async () => {
    const initial = await storage.getMiniGameScores();
    expect(initial.highScores).toEqual({});

    const first = await storage.saveMiniGameScore("whack-a-mole", 120, "2026-08-14T11:00:00.000Z");
    expect(first.isNewRecord).toBe(true);
    expect(first.scores.highScores["whack-a-mole"]).toBe(120);

    const lower = await storage.saveMiniGameScore("whack-a-mole", 80, "2026-08-14T11:05:00.000Z");
    expect(lower.isNewRecord).toBe(false);
    expect(lower.scores.highScores["whack-a-mole"]).toBe(120);

    const backup = await storage.exportBackup(new Date("2026-08-14T12:00:00.000Z"));
    await storage.resetAllData();
    expect((await storage.getMiniGameScores()).highScores).toEqual({});

    await storage.restoreBackup(backup);
    expect((await storage.getMiniGameScores()).highScores["whack-a-mole"]).toBe(120);
  });

  it("100問達成ボーナスは同日1回だけ加算され、スネア練習ポイントも加算できる", async () => {
    expect(await storage.hasClaimedDailyBonus("2026-12-07")).toBe(false);

    const first = await storage.claimDailyCenturyBonus("2026-12-07", 10, "2026-12-07T10:00:00.000Z");
    expect(first.claimed).toBe(true);
    expect(first.motivation.pointsBalance).toBe(10);
    expect(await storage.hasClaimedDailyBonus("2026-12-07")).toBe(true);

    const duplicate = await storage.claimDailyCenturyBonus("2026-12-07", 10, "2026-12-07T10:05:00.000Z");
    expect(duplicate.claimed).toBe(false);
    expect(duplicate.motivation.pointsBalance).toBe(10);

    const afterSnare = await storage.awardPracticePoints(3, "2026-12-07T10:10:00.000Z");
    expect(afterSnare.pointsBalance).toBe(13);
  });
});

async function seedSession(factory: IDBFactory, name: string, session: unknown): Promise<void> {
  await seedRecord(factory, name, STORE_NAMES.sessions, session);
}

async function seedMotivationState(factory: IDBFactory, name: string, state: MotivationState): Promise<void> {
  await seedRecord(factory, name, STORE_NAMES.motivation, state);
}

async function seedRecord(factory: IDBFactory, name: string, storeName: string, record: unknown): Promise<void> {
  const database = await openStudyDatabase(factory, name);
  const transaction = database.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(record);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

function createSession(mode: "reading" | "writing", questionIds: string[]) {
  return {
    id: `2026-08-14:kanji:${mode}:1`,
    subject: "kanji" as const,
    localDate: "2026-08-14",
    mode,
    batchNumber: 1,
    questionIds,
    items: questionIds.map((questionId, index) => ({
      id: `item-${index + 1}`,
      questionId,
      status: "pending" as const,
      mistakeCount: 0,
      usedGuide: false,
      impacts: {},
      unknownKanji: [],
      completedAt: null,
    })),
    currentIndex: 0,
    startedAt: "2026-08-14T10:00:00.000Z",
    updatedAt: "2026-08-14T10:00:00.000Z",
    completedAt: null,
  };
}

function createUnitSession(questionIds: string[]) {
  const id = "2026-08-14:units:quiz:1";
  return {
    id,
    subject: "units" as const,
    localDate: "2026-08-14",
    mode: "quiz" as const,
    batchNumber: 1,
    questionIds,
    items: questionIds.map((questionId, index) => ({
      id: `${id}:item:${index + 1}`,
      questionId,
      status: "pending" as const,
      mistakeCount: 0,
      usedGuide: false,
      unitStateKey: "length:conversion",
      counted: false,
      unknownCounted: false,
      completedAt: null,
    })),
    currentIndex: 0,
    startedAt: "2026-08-14T10:00:00.000Z",
    updatedAt: "2026-08-14T10:00:00.000Z",
    completedAt: null,
  };
}

function createUnitAttempt(overrides: Record<string, unknown>) {
  return {
    id: "unit-attempt",
    sessionId: "2026-08-14:units:quiz:1",
    sessionItemId: "2026-08-14:units:quiz:1:item:1",
    questionId: "units-conv-1",
    subject: "units" as const,
    mode: "quiz" as const,
    answer: "3000",
    correct: true,
    mistakes: 0,
    usedGuide: false,
    firstTryCorrect: true,
    unitStateKey: "length:conversion",
    answeredAt: "2026-08-14T10:01:00.000Z",
    ...overrides,
  };
}

function createSessionAttempt(overrides: Record<string, unknown>) {
  return {
    id: "session-attempt",
    sessionId: "session",
    sessionItemId: "item-1",
    questionId: "question",
    subject: "kanji" as const,
    mode: "reading" as const,
    answer: "",
    correct: false,
    mistakes: 0,
    usedGuide: false,
    firstTryCorrect: false,
    targetKanji: ["葉"],
    answeredAt: overrides.correct ? "2026-08-14T10:01:00.000Z" : "2026-08-14T10:00:30.000Z",
    ...overrides,
  };
}

function createFreePracticeAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: "free-attempt",
    sessionId: "free-practice" as const,
    questionId: "kanji-reading-leaf",
    subject: "kanji" as const,
    mode: "reading" as const,
    answer: "は",
    correct: true,
    mistakes: 0,
    usedGuide: false,
    firstTryCorrect: true,
    targetKanji: ["葉"],
    answeredAt: "2026-08-14T10:01:00.000Z",
    ...overrides,
  };
}

function createKanjiState(kanji: string, learned: boolean, readingWeakness: number, writingWeakness: number) {
  const stats = (weakness: number) => ({
    presentations: 0,
    firstTryCorrect: 0,
    mistakePresentations: 0,
    unknownCount: 0,
    strokeMistakes: 0,
    weakness,
    lastPresentedAt: null,
    lastFirstTryCorrectAt: null,
  });
  return {
    kanji,
    learned,
    reading: stats(readingWeakness),
    writing: stats(writingWeakness),
    updatedAt: "2026-08-14T09:00:00.000Z",
  };
}
