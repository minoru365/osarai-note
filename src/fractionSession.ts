import { createId } from "./id";
import type { FractionQuestion } from "./fractionContent";
import type { StudyStorage } from "./storage/indexedDb";
import {
  dailySessionId,
  isFractionSession,
  type DailyFractionSession,
  type DailySessionItem,
  type SelectableGrade,
  type StudyAttempt,
} from "./storage/schema";

export const DEFAULT_FRACTION_QUESTION_COUNT = 10;
const WEAK_SLOTS = 4;
const MAX_WEAKNESS = 10;

function stableHash(value: string): number {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

type FractionHistory = {
  presentations: number;
  weakness: number;
  lastPresentedAt: string;
};

function summarizeHistory(attempts: StudyAttempt[]): FractionHistory {
  const items = new Map<string, { missed: boolean }>();
  for (const attempt of attempts) {
    const key = attempt.sessionItemId ?? `${attempt.sessionId}:${attempt.questionId}`;
    const item = items.get(key) ?? { missed: false };
    if (!attempt.correct || attempt.usedGuide) item.missed = true;
    items.set(key, item);
  }
  let weakness = 0;
  for (const { missed } of items.values()) {
    weakness = missed ? Math.min(MAX_WEAKNESS, weakness + 1) : Math.max(0, weakness - 1);
  }
  return { presentations: items.size, weakness, lastPresentedAt: attempts.at(-1)?.answeredAt ?? "" };
}

type SelectionOptions = {
  limit?: number;
  grades?: readonly SelectableGrade[];
  attempts?: StudyAttempt[];
  seed?: string;
};

export function selectFractionQuestions(
  questions: FractionQuestion[],
  { limit = DEFAULT_FRACTION_QUESTION_COUNT, grades = [3, 4], attempts = [], seed = "fractions" }: SelectionOptions = {},
): FractionQuestion[] {
  const eligible = questions.filter((question) => grades.includes(question.grade));
  if (eligible.length === 0) return [];

  const attemptsByQuestion = new Map<string, StudyAttempt[]>();
  for (const attempt of attempts) {
    if (attempt.subject !== "fractions" || attempt.mode !== "quiz") continue;
    const list = attemptsByQuestion.get(attempt.questionId) ?? [];
    list.push(attempt);
    attemptsByQuestion.set(attempt.questionId, list);
  }

  const candidates = eligible.map((question) => ({
    question,
    ...summarizeHistory(attemptsByQuestion.get(question.id) ?? []),
    tie: stableHash(`${seed}:${question.id}`),
  }));

  const byWeakness = candidates
    .filter((candidate) => candidate.weakness > 0)
    .sort((left, right) => right.weakness - left.weakness
      || left.lastPresentedAt.localeCompare(right.lastPresentedAt)
      || left.tie - right.tie);

  const byCoverage = [...candidates].sort((left, right) => left.presentations - right.presentations || left.tie - right.tie);

  const selected: FractionQuestion[] = [];
  const selectedIds = new Set<string>();
  const typeCounts = new Map<string, number>();

  const takeFrom = (source: typeof candidates, upTo: number, maxPerType: number) => {
    for (const candidate of source) {
      if (selected.length >= upTo) return;
      if (selectedIds.has(candidate.question.id)) continue;
      const count = typeCounts.get(candidate.question.questionType) ?? 0;
      if (count >= maxPerType) continue;
      selected.push(candidate.question);
      selectedIds.add(candidate.question.id);
      typeCounts.set(candidate.question.questionType, count + 1);
    }
  };

  const weakLimit = Math.min(WEAK_SLOTS, limit);
  takeFrom(byWeakness, weakLimit, 2);
  takeFrom(byWeakness, weakLimit, limit);
  takeFrom(byCoverage, limit, 3);
  takeFrom(byCoverage, limit, limit);

  return selected
    .map((question) => ({ question, order: stableHash(`${seed}:order:${question.id}`) }))
    .sort((left, right) => left.order - right.order)
    .map(({ question }) => question);
}

function createFractionSession(
  localDate: string,
  batchNumber: number,
  questions: FractionQuestion[],
  now: Date,
): DailyFractionSession {
  const id = dailySessionId(localDate, "fractions", "quiz", batchNumber);
  const timestamp = now.toISOString();
  const items: DailySessionItem[] = questions.map((question, index) => ({
    id: `${id}:item:${index + 1}`,
    questionId: question.id,
    status: "pending",
    mistakeCount: 0,
    usedGuide: false,
    impacts: {},
    unknownKanji: [],
    completedAt: null,
  }));

  return {
    id,
    subject: "fractions",
    localDate,
    mode: "quiz",
    batchNumber,
    questionIds: questions.map((question) => question.id),
    items,
    currentIndex: 0,
    startedAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
  };
}

export async function startNextFractionBatch(
  storage: StudyStorage,
  questions: FractionQuestion[],
  localDate: string,
  now = new Date(),
  seed = createId(),
): Promise<DailyFractionSession | null> {
  const [gradeSettings, sessions, attempts] = await Promise.all([
    storage.getGradeSettings(),
    storage.listDailySessions(localDate, "fractions"),
    storage.listAttempts(),
  ]);
  if (gradeSettings.grades.length === 0) return null;

  const selected = selectFractionQuestions(questions, {
    grades: gradeSettings.grades,
    attempts,
    seed,
  });
  if (selected.length === 0) return null;

  const batchNumber = Math.max(0, ...sessions
    .filter(isFractionSession)
    .map((session) => session.batchNumber)) + 1;
  const session = createFractionSession(localDate, batchNumber, selected, now);
  await storage.createDailySession(session);
  const stored = await storage.getDailySession(session.id);
  return stored && isFractionSession(stored) ? stored : session;
}

export type FractionSessionSummary = {
  firstTryCorrect: number;
  correctedAfterMistake: number;
  unknown: number;
};

export function summarizeFractionSession(session: DailyFractionSession): FractionSessionSummary {
  return session.items.reduce<FractionSessionSummary>((summary, item) => {
    if (item.status !== "completed") return summary;
    if (item.usedGuide) summary.unknown += 1;
    else if (item.mistakeCount > 0) summary.correctedAfterMistake += 1;
    else summary.firstTryCorrect += 1;
    return summary;
  }, { firstTryCorrect: 0, correctedAfterMistake: 0, unknown: 0 });
}
