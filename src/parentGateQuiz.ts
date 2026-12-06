export type ParentQuizQuestion = {
  id: string;
  category: "数学" | "生活・社会" | "ことば" | "理科・英語";
  prompt: string;
  choices: readonly [string, string, string, string];
  answer: string;
};

export type PresentedParentQuiz = {
  id: string;
  category: ParentQuizQuestion["category"];
  prompt: string;
  choices: string[];
  answer: string;
};

/**
 * Questions an adult in Japan can answer in a couple of seconds without
 * looking anything up, while being beyond elementary 3rd–4th grade knowledge.
 * Used as a lightweight child-lock (not security authentication).
 */
export const PARENT_QUIZ_BANK: readonly ParentQuizQuestion[] = [
  {
    id: "math-neg-mul",
    category: "数学",
    prompt: "（−3）×（−4）の答えはどれ？",
    choices: ["12", "−12", "−7", "7"],
    answer: "12",
  },
  {
    id: "math-power",
    category: "数学",
    prompt: "2の3乗（2³）はいくつ？",
    choices: ["8", "6", "9", "16"],
    answer: "8",
  },
  {
    id: "math-sqrt",
    category: "数学",
    prompt: "√81（ルート81）はいくつ？",
    choices: ["9", "8", "18", "27"],
    answer: "9",
  },
  {
    id: "math-equation",
    category: "数学",
    prompt: "一次方程式 2x + 4 = 18 のとき、x はいくつ？",
    choices: ["7", "6", "9", "11"],
    answer: "7",
  },
  {
    id: "math-tax",
    category: "数学",
    prompt: "本体価格1,200円の商品に消費税10%を足すと税込いくら？",
    choices: ["1,320円", "1,210円", "1,300円", "1,420円"],
    answer: "1,320円",
  },
  {
    id: "math-discount",
    category: "数学",
    prompt: "定価2,000円の商品を30%引きで買うといくら？",
    choices: ["1,400円", "1,700円", "1,600円", "600円"],
    answer: "1,400円",
  },
  {
    id: "life-diet",
    category: "生活・社会",
    prompt: "日本の国会を構成する2つの院は、衆議院と何？",
    choices: ["参議院", "貴族院", "最高裁判所", "内閣府"],
    answer: "参議院",
  },
  {
    id: "life-reiwa",
    category: "生活・社会",
    prompt: "日本の元号「令和」が始まったのは西暦何年？",
    choices: ["2019年", "2018年", "2020年", "2016年"],
    answer: "2019年",
  },
  {
    id: "life-shaken",
    category: "生活・社会",
    prompt: "普通乗用車（新車）の初回車検は、登録から何年後？",
    choices: ["3年後", "1年後", "2年後", "5年後"],
    answer: "3年後",
  },
  {
    id: "life-beginner-mark",
    category: "生活・社会",
    prompt: "普通自動車免許を取ったあと、初心者マークの表示義務がある期間は？",
    choices: ["1年間", "3か月間", "6か月間", "3年間"],
    answer: "1年間",
  },
  {
    id: "life-income-tax",
    category: "生活・社会",
    prompt: "年末調整や確定申告で納める、個人の所得にかかる国税は？",
    choices: ["所得税", "固定資産税", "自動車税", "酒税"],
    answer: "所得税",
  },
  {
    id: "life-meridian",
    category: "生活・社会",
    prompt: "日本標準時子午線が通る兵庫県明石市は東経何度？",
    choices: ["135度", "120度", "145度", "180度"],
    answer: "135度",
  },
  {
    id: "word-chofuku",
    category: "ことば",
    prompt: "「重複」の一般的な読み方はどれ？",
    choices: ["ちょうふく", "おもふく", "かさふく", "しげふく"],
    answer: "ちょうふく",
  },
  {
    id: "word-sousai",
    category: "ことば",
    prompt: "「相殺」の正しい読み方はどれ？",
    choices: ["そうさい", "そうさつ", "あいさつ", "しょうさい"],
    answer: "そうさい",
  },
  {
    id: "word-daitai",
    category: "ことば",
    prompt: "「代替」の正しい読み方はどれ？",
    choices: ["だいたい", "たいがえ", "かわたい", "だいがい"],
    answer: "だいたい",
  },
  {
    id: "word-junshu",
    category: "ことば",
    prompt: "「遵守」の正しい読み方はどれ？",
    choices: ["じゅんしゅ", "そんしゅ", "ぜんしゅ", "しんしゅ"],
    answer: "じゅんしゅ",
  },
  {
    id: "word-zantei",
    category: "ことば",
    prompt: "「暫定」の正しい読み方はどれ？",
    choices: ["ざんてい", "ぜんてい", "かんてい", "さんてい"],
    answer: "ざんてい",
  },
  {
    id: "word-toushuu",
    category: "ことば",
    prompt: "「前例を踏襲する」の「踏襲」の意味に近いのは？",
    choices: ["前のやり方を受け継ぐ", "前のやり方をやめる", "新しく作り直す", "順番を逆にする"],
    answer: "前のやり方を受け継ぐ",
  },
  {
    id: "sci-h2o",
    category: "理科・英語",
    prompt: "水の化学式はどれ？",
    choices: ["H₂O", "CO₂", "O₂", "NaCl"],
    answer: "H₂O",
  },
  {
    id: "sci-co2",
    category: "理科・英語",
    prompt: "二酸化炭素の化学式はどれ？",
    choices: ["CO₂", "H₂O", "N₂", "H₂"],
    answer: "CO₂",
  },
  {
    id: "sci-kamakura",
    category: "理科・英語",
    prompt: "鎌倉幕府を開いた人物はだれ？",
    choices: ["源頼朝", "織田信長", "徳川家康", "聖徳太子"],
    answer: "源頼朝",
  },
  {
    id: "sci-edo",
    category: "理科・英語",
    prompt: "江戸幕府を開いた人物はだれ？",
    choices: ["徳川家康", "豊臣秀吉", "源義経", "足利尊氏"],
    answer: "徳川家康",
  },
  {
    id: "eng-wednesday",
    category: "理科・英語",
    prompt: "英語で「水曜日」を表すのはどれ？",
    choices: ["Wednesday", "Tuesday", "Thursday", "Saturday"],
    answer: "Wednesday",
  },
  {
    id: "eng-library",
    category: "理科・英語",
    prompt: "英語で「図書館」を意味する単語はどれ？",
    choices: ["library", "hospital", "station", "kitchen"],
    answer: "library",
  },
];

function shuffleChoices(items: readonly string[], random: () => number): string[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function pickParentQuiz(
  excludeId?: string,
  random: () => number = Math.random,
): PresentedParentQuiz {
  const candidates = excludeId && PARENT_QUIZ_BANK.length > 1
    ? PARENT_QUIZ_BANK.filter((question) => question.id !== excludeId)
    : PARENT_QUIZ_BANK;
  const chosen = candidates[Math.floor(random() * candidates.length)] ?? PARENT_QUIZ_BANK[0];
  return {
    id: chosen.id,
    category: chosen.category,
    prompt: chosen.prompt,
    choices: shuffleChoices(chosen.choices, random),
    answer: chosen.answer,
  };
}

export function isCorrectParentQuizAnswer(quiz: PresentedParentQuiz, choice: string): boolean {
  return choice === quiz.answer;
}
