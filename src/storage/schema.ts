export const STUDY_DB_NAME = "study-support";
export const STUDY_DB_VERSION = 4;

export const STORE_NAMES = {
  attempts: "attempts",
  kanjiStates: "kanjiStates",
  customQuestions: "customQuestions",
  sessions: "sessions",
  settings: "settings",
  motivation: "motivation",
  unitStates: "unitStates",
} as const;

// Single source of truth for the subjects the app knows about (ADR-0007).
// Used by attempts, daily sessions, and the content manifest alike.
export const SUBJECTS = ["kanji", "units", "fractions", "japan-map", "science"] as const;
export type Subject = typeof SUBJECTS[number];

export function isSubject(value: unknown): value is Subject {
  return typeof value === "string" && (SUBJECTS as readonly string[]).includes(value);
}

export type CharacterAttemptResult = {
  character: string;
  mistakes: number;
  usedGuide: boolean;
};

export type StudyAttempt = {
  id: string;
  sessionId: string;
  questionId: string;
  subject: Subject;
  mode: "reading" | "writing" | "quiz";
  answer: string;
  correct: boolean;
  mistakes: number;
  usedGuide: boolean;
  answeredAt: string;
  characterResults?: CharacterAttemptResult[];
  sessionItemId?: string;
  targetKanji?: string[];
  firstTryCorrect?: boolean;
};

export type KanjiSkillStats = {
  presentations: number;
  firstTryCorrect: number;
  mistakePresentations: number;
  unknownCount: number;
  strokeMistakes: number;
  weakness: number;
  lastPresentedAt: string | null;
  lastFirstTryCorrectAt: string | null;
};

export function createEmptyKanjiSkillStats(): KanjiSkillStats {
  return {
    presentations: 0,
    firstTryCorrect: 0,
    mistakePresentations: 0,
    unknownCount: 0,
    strokeMistakes: 0,
    weakness: 0,
    lastPresentedAt: null,
    lastFirstTryCorrectAt: null,
  };
}

export type KanjiState = {
  kanji: string;
  learned: boolean;
  reading: KanjiSkillStats;
  writing: KanjiSkillStats;
  updatedAt: string;
  // v1 fields are retained on migrated records so the upgrade never discards data.
  readingMastery?: number;
  writingMastery?: number;
  nextReviewAt?: string | null;
};

// Units weakness aggregate, keyed by `unitCategory:questionType` (ADR-0007).
// Kept in its own store because the key space does not map onto kanji's.
export type UnitState = {
  key: string;
  presentations: number;
  firstTryCorrect: number;
  mistakePresentations: number;
  unknownCount: number;
  weakness: number;
  lastPresentedAt: string | null;
  lastFirstTryCorrectAt: string | null;
  updatedAt: string;
};

export function createEmptyUnitState(key: string, updatedAt: string): UnitState {
  return {
    key,
    presentations: 0,
    firstTryCorrect: 0,
    mistakePresentations: 0,
    unknownCount: 0,
    weakness: 0,
    lastPresentedAt: null,
    lastFirstTryCorrectAt: null,
    updatedAt,
  };
}

export type KanjiStudyMode = "reading" | "writing";
export type SkillImpact = "increase" | "decrease";
export type DailySessionItemStatus = "pending" | "in-progress" | "completed";

export type DailySessionItem = {
  id: string;
  questionId: string;
  status: DailySessionItemStatus;
  mistakeCount: number;
  usedGuide: boolean;
  impacts: Record<string, SkillImpact>;
  unknownKanji: string[];
  completedAt: string | null;
};

export type DailyKanjiSession = {
  id: string;
  // Absent on records written before DB v4; read back as "kanji" (ADR-0007).
  subject: "kanji";
  localDate: string;
  mode: KanjiStudyMode;
  batchNumber: number;
  questionIds: string[];
  items: DailySessionItem[];
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type UnitSessionItem = {
  id: string;
  questionId: string;
  status: DailySessionItemStatus;
  mistakeCount: number;
  usedGuide: boolean;
  /** `unitCategory:questionType` this question counts towards. */
  unitStateKey: string;
  /** Set once the weakness aggregate has taken this question's first result. */
  counted: boolean;
  /**
   * Set once "分からない" has been counted for this question. Tracked apart from
   * `counted` so that pressing it on a later try is still recorded, matching
   * how kanji tracks `unknownKanji`.
   */
  unknownCounted: boolean;
  completedAt: string | null;
};

export type DailyUnitSession = {
  id: string;
  subject: "units";
  localDate: string;
  mode: "quiz";
  batchNumber: number;
  questionIds: string[];
  items: UnitSessionItem[];
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type DailyJapanMapSession = {
  id: string;
  subject: "japan-map";
  localDate: string;
  mode: "quiz";
  batchNumber: number;
  questionIds: string[];
  items: DailySessionItem[];
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type DailyFractionSession = {
  id: string;
  subject: "fractions";
  localDate: string;
  mode: "quiz";
  batchNumber: number;
  questionIds: string[];
  items: DailySessionItem[];
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
};

// Widens as subjects are added; the discriminator is `subject` (ADR-0007).
export type DailyStudySession = DailyKanjiSession | DailyUnitSession | DailyJapanMapSession | DailyFractionSession;

export function isKanjiSession(session: DailyStudySession): session is DailyKanjiSession {
  return session.subject === "kanji";
}

export function isUnitSession(session: DailyStudySession): session is DailyUnitSession {
  return session.subject === "units";
}

export function isJapanMapSession(session: DailyStudySession): session is DailyJapanMapSession {
  return session.subject === "japan-map";
}

export function isFractionSession(session: DailyStudySession): session is DailyFractionSession {
  return session.subject === "fractions";
}

export function dailySessionId(
  localDate: string,
  subject: Subject,
  mode: string,
  batchNumber: number,
): string {
  return `${localDate}:${subject}:${mode}:${batchNumber}`;
}

export type KanjiSessionAttempt = StudyAttempt & {
  subject: "kanji";
  mode: KanjiStudyMode;
  sessionItemId: string;
  targetKanji: string[];
  firstTryCorrect: boolean;
};

export type UnitSessionAttempt = StudyAttempt & {
  subject: "units";
  mode: "quiz";
  sessionItemId: string;
  /** `unitCategory:questionType`, the units weakness aggregate key. */
  unitStateKey: string;
  firstTryCorrect: boolean;
};

export type JapanMapSessionAttempt = StudyAttempt & {
  subject: "japan-map";
  mode: "quiz";
  sessionItemId: string;
  firstTryCorrect: boolean;
};

export type FractionSessionAttempt = StudyAttempt & {
  subject: "fractions";
  mode: "quiz";
  sessionItemId: string;
  firstTryCorrect: boolean;
};

export type KanjiFreePracticeAttempt = StudyAttempt & {
  subject: "kanji";
  mode: KanjiStudyMode;
  sessionId: "free-practice";
  targetKanji: string[];
  firstTryCorrect: boolean;
};

export type AppSettings = {
  id: "app";
  dailyQuestionCount: number;
  updatedAt: string;
};

/**
 * Which units the child has not been taught yet, as `category:grade` groups
 * (docs/units-plan.md 1.2) — e.g. "area:4". Everything is treated as taught
 * until a parent marks it otherwise, matching how kanji default to learned.
 * Lives in the existing settings store, so it needs no schema version bump.
 */
export type UnitLearningSettings = {
  id: "units";
  unlearnedGroups: string[];
  updatedAt: string;
};

export function unitLearningGroup(category: string, grade: number): string {
  return `${category}:${grade}`;
}

/**
 * Which grades the child is practising, shared by every subject (ADR-0009).
 * Lives in the settings store next to the other `id`-keyed records, so adding
 * it needs no schema version bump. Empty means nothing is selected, which the
 * screens surface rather than silently falling back to every grade.
 */
export const SELECTABLE_GRADES = [3, 4] as const;
export type SelectableGrade = typeof SELECTABLE_GRADES[number];

export type GradeSettings = {
  id: "grades";
  grades: SelectableGrade[];
  updatedAt: string;
};

export function createDefaultGradeSettings(updatedAt = ""): GradeSettings {
  return { id: "grades", grades: [...SELECTABLE_GRADES], updatedAt };
}

export function isSelectableGrade(value: unknown): value is SelectableGrade {
  return SELECTABLE_GRADES.some((grade) => grade === value);
}

export const MINI_GAME_IDS = ["whack-a-mole", "memory-match", "color-sequence", "star-catch"] as const;
export type MiniGameId = typeof MINI_GAME_IDS[number];

/**
 * Best scores for point-unlocked mini-games. Lives in the existing settings
 * store next to `grades` and `units` so no DB schema version bump is needed.
 */
export type MiniGameScoresSettings = {
  id: "minigame-scores";
  highScores: Partial<Record<MiniGameId, number>>;
  updatedAt: string;
};

export function createDefaultMiniGameScores(updatedAt = ""): MiniGameScoresSettings {
  return { id: "minigame-scores", highScores: {}, updatedAt };
}

/**
 * Tracks local dates where the child claimed the 100-question daily bonus.
 * Lives in the existing settings store so no DB schema version bump is needed.
 */
export type DailyBonusSettings = {
  id: "daily-bonus";
  claimedDates: string[];
  updatedAt: string;
};

export function createDefaultDailyBonusSettings(updatedAt = ""): DailyBonusSettings {
  return { id: "daily-bonus", claimedDates: [], updatedAt };
}

export type SaveAttemptResult = "added" | "duplicate";

// Motivation feature (ADR-0006/0012): a single subject-independent point ledger
// and pet growth state, kept in its own store so existing progress data never moves.
// The order is intentional: completing one pet deterministically unlocks the next.
export const PET_SPECIES = [
  "hiyoko",
  "usagi",
  "kitsune",
  "lion",
  "penguin",
  "panda",
  "kuma",
] as const;
export type PetSpeciesId = typeof PET_SPECIES[number];

export const FOOD_COSTS = [1, 3, 5] as const;
export type FoodCost = typeof FOOD_COSTS[number];

export const POINTS_PER_GROWTH_STAGE = 100;
export const GROWTH_STAGE_COUNT = 5;
export const POINTS_TO_COMPLETE_PET = POINTS_PER_GROWTH_STAGE * GROWTH_STAGE_COUNT;
export const NEGLECT_THRESHOLD_DAYS = 3;

export function growthStage(investedPoints: number): number {
  return Math.min(GROWTH_STAGE_COUNT, Math.floor(investedPoints / POINTS_PER_GROWTH_STAGE) + 1);
}

/**
 * Old v3 data could end with two completed pets and no active pet. The new
 * sequence continues that state with the third pet without rewriting any
 * earned points, dates, or completion history. The normalized value is only
 * written when the next atomic study/feed operation already writes motivation.
 */
export function normalizeMotivationState(state: MotivationState): MotivationState {
  if (!Array.isArray(state.completedPets)) return state;
  const nextSpecies = PET_SPECIES[state.completedPets.length] ?? null;
  if (state.activePetSpecies !== null || nextSpecies === null || state.completedPets.length < 2) return state;
  return { ...state, activePetSpecies: nextSpecies, activePetInvestedPoints: 0 };
}

export function isPetNeglected(lastAnsweredAt: string | null, now: Date): boolean {
  if (!lastAnsweredAt) return false;
  const elapsedMs = now.getTime() - new Date(lastAnsweredAt).getTime();
  return elapsedMs >= NEGLECT_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;
}

export type CompletedPet = {
  species: PetSpeciesId;
  completedAt: string;
};

export type MotivationState = {
  id: "app";
  pointsBalance: number;
  activePetSpecies: PetSpeciesId | null;
  activePetInvestedPoints: number;
  completedPets: CompletedPet[];
  lastAnsweredAt: string | null;
  updatedAt: string;
};

export function createInitialMotivationState(updatedAt: string): MotivationState {
  return {
    id: "app",
    pointsBalance: 0,
    activePetSpecies: PET_SPECIES[0],
    activePetInvestedPoints: 0,
    completedPets: [],
    lastAnsweredAt: null,
    updatedAt,
  };
}
