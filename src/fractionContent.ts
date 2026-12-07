import { validateManifest } from "./contentPack";

export const FRACTION_QUESTION_TYPES = [
  "diagram",
  "number-line",
  "classify",
  "convert",
  "compare",
  "arithmetic",
] as const;

export type FractionQuestionType = typeof FRACTION_QUESTION_TYPES[number];

export const FRACTION_TYPE_LABELS: Record<FractionQuestionType, string> = {
  diagram: "図から読む",
  "number-line": "数直線",
  classify: "分数の種類",
  convert: "分数の変換",
  compare: "大小くらべ",
  arithmetic: "たし算・ひき算",
};

export type FractionValue = {
  whole?: number;
  numerator: number;
  denominator: number;
};

export type FractionChoice = {
  value: string;
  label?: string;
  fraction?: FractionValue;
};

export type FractionVisual =
  | { kind: "tape"; denominator: number; filledParts: number; totalWholes: number }
  | { kind: "circle"; denominator: number; filledParts: number; totalWholes: number }
  | { kind: "number-line"; denominator: number; targetNumerator: number; maxWhole: number }
  | { kind: "compare"; left: FractionValue; right: FractionValue }
  | { kind: "expression"; left: FractionValue; operator: "+" | "-"; right: FractionValue }
  | { kind: "single"; fraction: FractionValue };

export type FractionQuestion = {
  id: string;
  subject: "fractions";
  mode: "quiz";
  grade: 3 | 4;
  questionType: FractionQuestionType;
  prompt: string;
  visual: FractionVisual;
  choices: FractionChoice[];
  answer: string;
  explanation: string;
};

export type FractionContentPack = {
  schemaVersion: 1;
  contentVersion: string;
  subject: "fractions";
  questions: FractionQuestion[];
};

export function formatFractionAccessible(value: FractionValue): string {
  const whole = value.whole ?? 0;
  if (value.numerator === 0) return `${whole}`;
  if (whole > 0) return `${whole}と${value.denominator}分の${value.numerator}`;
  return `${value.denominator}分の${value.numerator}`;
}

export function formatFractionText(value: FractionValue): string {
  const whole = value.whole ?? 0;
  if (value.numerator === 0) return `${whole}`;
  if (whole > 0) return `${whole}と${value.numerator}/${value.denominator}`;
  return `${value.numerator}/${value.denominator}`;
}

function isValidFractionValue(value: unknown): value is FractionValue {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.whole !== undefined && (!Number.isInteger(record.whole) || (record.whole as number) < 0)) {
    return false;
  }
  return Number.isInteger(record.numerator)
    && (record.numerator as number) >= 0
    && Number.isInteger(record.denominator)
    && (record.denominator as number) >= 1;
}

function isValidVisual(value: unknown): value is FractionVisual {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  switch (record.kind) {
    case "tape":
    case "circle":
      return Number.isInteger(record.denominator) && (record.denominator as number) >= 2
        && Number.isInteger(record.filledParts) && (record.filledParts as number) >= 1
        && Number.isInteger(record.totalWholes) && (record.totalWholes as number) >= 1
        && (record.filledParts as number) <= (record.denominator as number) * (record.totalWholes as number);
    case "number-line":
      return Number.isInteger(record.denominator) && (record.denominator as number) >= 2
        && Number.isInteger(record.targetNumerator) && (record.targetNumerator as number) >= 1
        && Number.isInteger(record.maxWhole) && (record.maxWhole as number) >= 1
        && (record.targetNumerator as number) <= (record.denominator as number) * (record.maxWhole as number);
    case "compare":
      return isValidFractionValue(record.left) && isValidFractionValue(record.right);
    case "expression":
      return isValidFractionValue(record.left)
        && (record.operator === "+" || record.operator === "-")
        && isValidFractionValue(record.right);
    case "single":
      return isValidFractionValue(record.fraction);
    default:
      return false;
  }
}

export function validateFractionContentPack(value: unknown): FractionContentPack {
  if (!value || typeof value !== "object") throw new Error("分数パックの形式が不正です");
  const pack = value as Partial<FractionContentPack>;
  if (pack.schemaVersion !== 1 || pack.subject !== "fractions" || typeof pack.contentVersion !== "string" || !Array.isArray(pack.questions)) {
    throw new Error("分数パックのヘッダが不正です");
  }

  const seenIds = new Set<string>();
  const validQuestions: FractionQuestion[] = [];

  for (const raw of pack.questions) {
    if (!raw || typeof raw !== "object") throw new Error("分数問題の形式が不正です");
    const question = raw as Partial<FractionQuestion>;
    if (typeof question.questionType === "string"
      && !(FRACTION_QUESTION_TYPES as readonly string[]).includes(question.questionType)) {
      continue;
    }
    if (typeof question.id !== "string" || question.id.length === 0 || seenIds.has(question.id)) {
      throw new Error(`分数問題IDが不正または重複しています: ${String(question.id)}`);
    }
    seenIds.add(question.id);

    if (question.subject !== "fractions"
      || question.mode !== "quiz"
      || (question.grade !== 3 && question.grade !== 4)
      || typeof question.prompt !== "string" || question.prompt.length === 0
      || typeof question.explanation !== "string" || question.explanation.length === 0
      || !isValidVisual(question.visual)
      || !Array.isArray(question.choices) || question.choices.length < 3 || question.choices.length > 4
      || typeof question.answer !== "string" || question.answer.length === 0) {
      throw new Error(`分数問題の内容が不正です: ${question.id}`);
    }

    const choiceValues = new Set<string>();
    for (const choice of question.choices) {
      if (!choice || typeof choice !== "object" || typeof choice.value !== "string" || choice.value.length === 0) {
        throw new Error(`選択肢が不正です: ${question.id}`);
      }
      if (!choice.label && !isValidFractionValue(choice.fraction)) {
        throw new Error(`選択肢の表示情報が不足しています: ${question.id}`);
      }
      if (choice.fraction && !isValidFractionValue(choice.fraction)) {
        throw new Error(`選択肢の分数が不正です: ${question.id}`);
      }
      if (choiceValues.has(choice.value)) {
        throw new Error(`選択肢が重複しています: ${question.id}`);
      }
      choiceValues.add(choice.value);
    }

    if (!choiceValues.has(question.answer)) {
      throw new Error(`正解が選択肢に含まれていません: ${question.id}`);
    }

    validQuestions.push(question as FractionQuestion);
  }

  return {
    schemaVersion: 1,
    contentVersion: pack.contentVersion,
    subject: "fractions",
    questions: validQuestions,
  };
}

export async function loadFractionQuestions(fetcher: typeof fetch = fetch): Promise<FractionQuestion[]> {
  const contentRoot = new URL(`${import.meta.env.BASE_URL}content/`, document.baseURI);
  const manifestResponse = await fetcher(new URL("manifest.json", contentRoot), { cache: "no-cache" });
  if (!manifestResponse.ok) throw new Error("問題パック一覧を取得できませんでした");
  const manifest = validateManifest(await manifestResponse.json());
  const packEntry = manifest.packs.find((pack) => pack.subject === "fractions");
  if (!packEntry) return [];
  const response = await fetcher(new URL(packEntry.url, contentRoot), { cache: "no-cache" });
  if (!response.ok) throw new Error(`分数問題を読み込めませんでした (${response.status})`);
  const pack = validateFractionContentPack(await response.json());
  return pack.questions;
}
