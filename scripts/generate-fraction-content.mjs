import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const CONTENT_VERSION = "2026.12.07-1";

function stableHash(value) {
  let hash = 2166136261;
  for (const ch of value) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function deterministicShuffle(items, seed) {
  return [...items]
    .map((item, idx) => ({ item, order: stableHash(`${seed}:${idx}:${item.value}`) }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

function frac(numerator, denominator, whole = 0) {
  return whole > 0 ? { whole, numerator, denominator } : { numerator, denominator };
}

function integerVal(whole) {
  return { whole, numerator: 0, denominator: 1 };
}

function keyOf(v) {
  const w = v.whole ?? 0;
  if (v.numerator === 0) return `${w}`;
  return w > 0 ? `${w} ${v.numerator}/${v.denominator}` : `${v.numerator}/${v.denominator}`;
}

function readingOf(v) {
  const w = v.whole ?? 0;
  if (v.numerator === 0) return `${w}`;
  return w > 0 ? `${w}と${v.denominator}分の${v.numerator}` : `${v.denominator}分の${v.numerator}`;
}

function fracChoice(v) {
  return { value: keyOf(v), fraction: v };
}

function uniqueChoices(answerVal, distractors, seed) {
  const answerChoice = fracChoice(answerVal);
  const seen = new Set([answerChoice.value]);
  const list = [answerChoice];
  for (const d of distractors) {
    const c = fracChoice(d);
    if (!seen.has(c.value)) {
      seen.add(c.value);
      list.push(c);
    }
    if (list.length === 4) break;
  }
  if (list.length !== 4) {
    throw new Error(`Expected 4 unique choices for ${seed}, got ${list.length}`);
  }
  return deterministicShuffle(list, seed);
}

function toImproperNum(v) {
  return (v.whole ?? 0) * v.denominator + v.numerator;
}

function buildQuestions() {
  const questions = [];

  // ---------------------------------------------------------------------------
  // Grade 3: Diagram (tape & circle, <= 1)
  // ---------------------------------------------------------------------------
  const g3Diagrams = [
    { kind: "tape", d: 2, n: 1 },
    { kind: "tape", d: 3, n: 1 },
    { kind: "tape", d: 3, n: 2 },
    { kind: "tape", d: 4, n: 1 },
    { kind: "tape", d: 4, n: 3 },
    { kind: "tape", d: 5, n: 2 },
    { kind: "tape", d: 5, n: 4 },
    { kind: "tape", d: 6, n: 5 },
    { kind: "tape", d: 7, n: 3 },
    { kind: "tape", d: 8, n: 5 },
    { kind: "tape", d: 10, n: 7 },
    { kind: "circle", d: 2, n: 1 },
    { kind: "circle", d: 3, n: 2 },
    { kind: "circle", d: 4, n: 1 },
    { kind: "circle", d: 4, n: 3 },
    { kind: "circle", d: 5, n: 3 },
    { kind: "circle", d: 6, n: 1 },
    { kind: "circle", d: 6, n: 5 },
    { kind: "circle", d: 8, n: 3 },
    { kind: "circle", d: 8, n: 7 },
  ];

  for (const { kind, d, n } of g3Diagrams) {
    const id = `frac-g3-diag-${kind}-${n}-${d}`;
    const ans = frac(n, d);
    const distractors = [
      frac(d - n === 0 ? 1 : d - n, d),
      frac(n, d + 1),
      frac(Math.max(1, n - 1 === 0 ? n + 1 : n - 1), d),
      frac(d, n === 1 ? d + 1 : n),
      frac(n + 1, d + 1),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 3,
      questionType: "diagram",
      prompt: "色のついた大きさは、1のいくつ分をあらわす分数ですか。",
      visual: { kind, denominator: d, filledParts: n, totalWholes: 1 },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `1を${d}こに分けたうちの${n}こ分なので、${readingOf(ans)}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 3: Number line (0 to 1)
  // ---------------------------------------------------------------------------
  const g3Lines = [
    { d: 3, n: 2 },
    { d: 4, n: 1 },
    { d: 4, n: 3 },
    { d: 5, n: 1 },
    { d: 5, n: 2 },
    { d: 5, n: 4 },
    { d: 6, n: 1 },
    { d: 6, n: 5 },
    { d: 7, n: 4 },
    { d: 8, n: 3 },
    { d: 8, n: 5 },
    { d: 8, n: 7 },
    { d: 10, n: 3 },
    { d: 10, n: 9 },
  ];

  for (const { d, n } of g3Lines) {
    const id = `frac-g3-line-${n}-${d}`;
    const ans = frac(n, d);
    const distractors = [
      frac(Math.min(d - 1, n + 1), d),
      frac(Math.max(1, n - 1), d),
      frac(n, d + 1),
      frac(n, Math.max(2, d - 1)),
      frac(d - n, d),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 3,
      questionType: "number-line",
      prompt: "数直線の▼がさしている大きさは、どの分数ですか。",
      visual: { kind: "number-line", denominator: d, targetNumerator: n, maxWhole: 1 },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `0から1までを${d}こに分けた${n}つめなので、${readingOf(ans)}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 3: Compare (same denominator & with 1)
  // ---------------------------------------------------------------------------
  const g3Compares = [
    { left: frac(2, 5), right: frac(4, 5) },
    { left: frac(5, 6), right: frac(3, 6) },
    { left: frac(3, 7), right: frac(6, 7) },
    { left: frac(7, 8), right: frac(5, 8) },
    { left: frac(4, 4), right: integerVal(1) },
    { left: integerVal(1), right: frac(5, 5) },
    { left: frac(3, 4), right: integerVal(1) },
    { left: integerVal(1), right: frac(7, 8) },
    { left: frac(3, 9), right: frac(5, 9) },
    { left: frac(8, 10), right: frac(6, 10) },
    { left: frac(2, 3), right: frac(1, 3) },
    { left: frac(6, 6), right: integerVal(1) },
  ];

  for (let i = 0; i < g3Compares.length; i += 1) {
    const { left, right } = g3Compares[i];
    const lv = toImproperNum(left) * right.denominator;
    const rv = toImproperNum(right) * left.denominator;
    const sym = lv < rv ? "<" : lv > rv ? ">" : "=";
    const id = `frac-g3-cmp-${i + 1}`;
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 3,
      questionType: "compare",
      prompt: "□にはいる記号（<、=、>）をえらぼう。",
      visual: { kind: "compare", left, right },
      choices: [
        { value: "<", label: "<" },
        { value: "=", label: "=" },
        { value: ">", label: ">" },
      ],
      answer: sym,
      explanation: sym === "="
        ? `${readingOf(left)}と${readingOf(right)}は同じ大きさです。`
        : `${readingOf(left)} ${sym} ${readingOf(right)} です。分母が同じなら分子が大きいほうが大きくなります。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 3: Arithmetic (same denominator, sum <= 1)
  // ---------------------------------------------------------------------------
  const g3Arith = [
    { op: "+", d: 4, a: 1, b: 2 },
    { op: "+", d: 5, a: 1, b: 2 },
    { op: "+", d: 5, a: 2, b: 2 },
    { op: "+", d: 5, a: 2, b: 3 },
    { op: "+", d: 6, a: 1, b: 4 },
    { op: "+", d: 7, a: 2, b: 3 },
    { op: "+", d: 7, a: 3, b: 4 },
    { op: "+", d: 8, a: 3, b: 2 },
    { op: "+", d: 9, a: 4, b: 3 },
    { op: "+", d: 10, a: 3, b: 4 },
    { op: "-", d: 4, a: 3, b: 2 },
    { op: "-", d: 5, a: 4, b: 1 },
    { op: "-", d: 5, a: 4, b: 3 },
    { op: "-", d: 6, a: 5, b: 4 },
    { op: "-", d: 7, a: 6, b: 2 },
    { op: "-", d: 8, a: 7, b: 4 },
    { op: "-", d: 9, a: 8, b: 3 },
    { op: "-", d: 10, a: 9, b: 2 },
  ];

  for (let i = 0; i < g3Arith.length; i += 1) {
    const { op, d, a, b } = g3Arith[i];
    const resNum = op === "+" ? a + b : a - b;
    const isOne = resNum === d;
    const ans = isOne ? integerVal(1) : frac(resNum, d);
    const id = `frac-g3-arith-${i + 1}`;
    const distractors = isOne
      ? [frac(d - 1, d), frac(1, d), frac(d, d * 2), frac(2, d)]
      : [
        frac(Math.max(1, resNum + 1), d),
        frac(Math.max(1, resNum - 1), d),
        frac(resNum, d * 2),
        frac(Math.min(d, resNum + 2), d),
      ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 3,
      questionType: "arithmetic",
      prompt: "計算の答えをえらぼう。",
      visual: { kind: "expression", left: frac(a, d), operator: op, right: frac(b, d) },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: isOne
        ? `分子を${op === "+" ? "たす" : "ひく"}と${d}分の${d}になり、ちょうど1です。`
        : `分母の${d}はそのままで、分子の ${a} ${op} ${b} = ${resNum} を計算すると${readingOf(ans)}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Diagram (> 1, mixed fractions)
  // ---------------------------------------------------------------------------
  const g4Diagrams = [
    { kind: "tape", d: 3, filled: 4, wholes: 2 },
    { kind: "tape", d: 3, filled: 5, wholes: 2 },
    { kind: "tape", d: 4, filled: 5, wholes: 2 },
    { kind: "tape", d: 4, filled: 7, wholes: 2 },
    { kind: "tape", d: 5, filled: 7, wholes: 2 },
    { kind: "tape", d: 5, filled: 9, wholes: 2 },
    { kind: "tape", d: 4, filled: 9, wholes: 3 },
    { kind: "circle", d: 2, filled: 3, wholes: 2 },
    { kind: "circle", d: 3, filled: 5, wholes: 2 },
    { kind: "circle", d: 4, filled: 5, wholes: 2 },
    { kind: "circle", d: 4, filled: 7, wholes: 2 },
    { kind: "circle", d: 5, filled: 8, wholes: 2 },
  ];

  for (const { kind, d, filled, wholes } of g4Diagrams) {
    const w = Math.floor(filled / d);
    const rem = filled % d;
    const ans = frac(rem, d, w);
    const id = `frac-g4-diag-${kind}-${filled}-${d}`;
    const distractors = [
      frac(rem, d, w + 1),
      frac(rem === 1 ? Math.min(d - 1, 2) : rem - 1, d, w),
      frac(d - rem, d, w),
      frac(rem, d + 1, w),
      frac(rem, d + 2, w),
      frac(filled, d),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "diagram",
      prompt: "色のついた大きさを、帯分数であらわそう。",
      visual: { kind, denominator: d, filledParts: filled, totalWholes: wholes },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `1が${w}こ分と、あと${d}分の${rem}なので、${readingOf(ans)}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Number line (> 1)
  // ---------------------------------------------------------------------------
  const g4Lines = [
    { d: 3, n: 4, maxWhole: 2, mode: "improper" },
    { d: 3, n: 5, maxWhole: 2, mode: "mixed" },
    { d: 4, n: 5, maxWhole: 2, mode: "improper" },
    { d: 4, n: 7, maxWhole: 2, mode: "mixed" },
    { d: 5, n: 6, maxWhole: 2, mode: "improper" },
    { d: 5, n: 8, maxWhole: 2, mode: "mixed" },
    { d: 5, n: 9, maxWhole: 2, mode: "improper" },
    { d: 6, n: 7, maxWhole: 2, mode: "improper" },
    { d: 6, n: 11, maxWhole: 2, mode: "mixed" },
    { d: 3, n: 7, maxWhole: 3, mode: "mixed" },
    { d: 3, n: 8, maxWhole: 3, mode: "improper" },
    { d: 4, n: 9, maxWhole: 3, mode: "mixed" },
    { d: 4, n: 11, maxWhole: 3, mode: "improper" },
    { d: 5, n: 12, maxWhole: 3, mode: "mixed" },
  ];

  for (const { d, n, maxWhole, mode } of g4Lines) {
    const w = Math.floor(n / d);
    const rem = n % d;
    const ans = mode === "mixed" ? frac(rem, d, w) : frac(n, d);
    const id = `frac-g4-line-${mode}-${n}-${d}`;
    const distractors = mode === "mixed"
      ? [
        frac(Math.min(d - 1, rem + 1), d, w),
        frac(Math.max(1, rem - 1), d, w),
        frac(rem, d, w + 1),
        frac(d - rem, d, w),
        frac(rem, d + 1, w),
        frac(Math.max(1, rem), d, Math.max(0, w - 1)),
      ]
      : [
        frac(n + 1, d),
        frac(n - 1, d),
        frac(n + 2, d),
        frac(n, d + 1),
      ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "number-line",
      prompt: mode === "mixed"
        ? "数直線の▼がさしている大きさを、帯分数でえらぼう。"
        : "数直線の▼がさしている大きさを、仮分数でえらぼう。",
      visual: { kind: "number-line", denominator: d, targetNumerator: n, maxWhole },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: mode === "mixed"
        ? `${w}からさらに${d}分の${rem}進んだ位置なので、${readingOf(ans)}です。`
        : `${d}分の1が${n}こ分なので、${readingOf(ans)}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Classify (真分数・仮分数・帯分数)
  // ---------------------------------------------------------------------------
  const g4Classify = [
    { v: frac(2, 5), ans: "真分数", reason: "分子（2）が分母（5）より小さい分数" },
    { v: frac(3, 4), ans: "真分数", reason: "分子（3）が分母（4）より小さい分数" },
    { v: frac(5, 8), ans: "真分数", reason: "分子（5）が分母（8）より小さい分数" },
    { v: frac(1, 6), ans: "真分数", reason: "分子（1）が分母（6）より小さい分数" },
    { v: frac(6, 7), ans: "真分数", reason: "分子（6）が分母（7）より小さい分数" },
    { v: frac(4, 9), ans: "真分数", reason: "分子（4）が分母（9）より小さい分数" },
    { v: frac(4, 4), ans: "仮分数", reason: "分子と分母が同じ（1に等しい）分数" },
    { v: frac(5, 3), ans: "仮分数", reason: "分子（5）が分母（3）より大きい分数" },
    { v: frac(7, 4), ans: "仮分数", reason: "分子（7）が分母（4）より大きい分数" },
    { v: frac(6, 6), ans: "仮分数", reason: "分子と分母が同じ分数" },
    { v: frac(9, 5), ans: "仮分数", reason: "分子（9）が分母（5）より大きい分数" },
    { v: frac(11, 8), ans: "仮分数", reason: "分子（11）が分母（8）より大きい分数" },
    { v: frac(1, 3, 1), ans: "帯分数", reason: "整数（1）と真分数の和で表した分数" },
    { v: frac(2, 5, 2), ans: "帯分数", reason: "整数（2）と真分数の和で表した分数" },
    { v: frac(3, 4, 1), ans: "帯分数", reason: "整数（1）と真分数の和で表した分数" },
    { v: frac(1, 6, 3), ans: "帯分数", reason: "整数（3）と真分数の和で表した分数" },
    { v: frac(4, 7, 2), ans: "帯分数", reason: "整数（2）と真分数の和で表した分数" },
    { v: frac(5, 8, 1), ans: "帯分数", reason: "整数（1）と真分数の和で表した分数" },
  ];

  for (let i = 0; i < g4Classify.length; i += 1) {
    const { v, ans, reason } = g4Classify[i];
    questions.push({
      id: `frac-g4-cls-${i + 1}`,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "classify",
      prompt: "この分数は、どの種類の分数ですか。",
      visual: { kind: "single", fraction: v },
      choices: [
        { value: "真分数", label: "真分数" },
        { value: "仮分数", label: "仮分数" },
        { value: "帯分数", label: "帯分数" },
      ],
      answer: ans,
      explanation: `${readingOf(v)}は${reason}なので、${ans}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Convert (仮分数↔帯分数・整数)
  // ---------------------------------------------------------------------------
  const g4ImproperToMixed = [
    { n: 5, d: 3 },
    { n: 7, d: 3 },
    { n: 7, d: 4 },
    { n: 9, d: 4 },
    { n: 11, d: 4 },
    { n: 8, d: 5 },
    { n: 12, d: 5 },
    { n: 14, d: 5 },
    { n: 11, d: 6 },
    { n: 13, d: 6 },
    { n: 15, d: 7 },
    { n: 19, d: 8 },
  ];

  for (const { n, d } of g4ImproperToMixed) {
    const w = Math.floor(n / d);
    const rem = n % d;
    const ans = frac(rem, d, w);
    const id = `frac-g4-conv-i2m-${n}-${d}`;
    const distractors = [
      frac(rem, d, w + 1),
      frac(rem === 1 ? Math.min(d - 1, 2) : rem - 1, d, w),
      frac(d - rem, d, w),
      frac(Math.min(d - 1, rem + 1), d, Math.max(1, w - 1)),
      frac(rem, d + 1, w),
      frac(rem, d, w + 2),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "convert",
      prompt: "この仮分数を、帯分数になおそう。",
      visual: { kind: "single", fraction: frac(n, d) },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `${n} ÷ ${d} = ${w} あまり ${rem} なので、${readingOf(ans)}になります。`,
    });
  }

  const g4MixedToImproper = [
    { w: 1, r: 2, d: 3 },
    { w: 2, r: 1, d: 3 },
    { w: 1, r: 3, d: 4 },
    { w: 2, r: 3, d: 4 },
    { w: 1, r: 2, d: 5 },
    { w: 2, r: 4, d: 5 },
    { w: 3, r: 1, d: 5 },
    { w: 1, r: 5, d: 6 },
    { w: 2, r: 3, d: 7 },
    { w: 2, r: 5, d: 8 },
  ];

  for (const { w, r, d } of g4MixedToImproper) {
    const n = w * d + r;
    const ans = frac(n, d);
    const id = `frac-g4-conv-m2i-${w}-${r}-${d}`;
    const distractors = [
      frac(w + r, d),
      frac(n + 1, d),
      frac(n - 1, d),
      frac(n + d, d),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "convert",
      prompt: "この帯分数を、仮分数になおそう。",
      visual: { kind: "single", fraction: frac(r, d, w) },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `${d} × ${w} + ${r} = ${n} なので、${readingOf(ans)}になります。`,
    });
  }

  const g4ImproperToInt = [
    { n: 6, d: 3 },
    { n: 8, d: 4 },
    { n: 12, d: 4 },
    { n: 15, d: 5 },
    { n: 18, d: 6 },
    { n: 24, d: 8 },
  ];

  for (const { n, d } of g4ImproperToInt) {
    const w = n / d;
    const ans = integerVal(w);
    const id = `frac-g4-conv-i2int-${n}-${d}`;
    const distractors = [
      integerVal(w + 1),
      integerVal(Math.max(1, w - 1)),
      frac(1, d, w),
      integerVal(w + 2),
    ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "convert",
      prompt: "この仮分数を、整数になおそう。",
      visual: { kind: "single", fraction: frac(n, d) },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `${n} ÷ ${d} = ${w} でわりきれるので、${w}です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Compare (improper & mixed)
  // ---------------------------------------------------------------------------
  const g4Compares = [
    { left: frac(5, 3), right: frac(1, 3, 1) },
    { left: frac(7, 4), right: frac(3, 4, 1) },
    { left: frac(9, 4), right: frac(1, 4, 2) },
    { left: frac(11, 5), right: frac(3, 5, 2) },
    { left: frac(2, 5, 1), right: frac(8, 5) },
    { left: frac(3, 4, 2), right: frac(10, 4) },
    { left: frac(8, 4), right: integerVal(2) },
    { left: integerVal(3), right: frac(14, 5) },
    { left: frac(13, 6), right: frac(1, 6, 2) },
    { left: frac(5, 6, 1), right: frac(12, 6) },
    { left: frac(17, 7), right: frac(2, 7, 2) },
    { left: frac(15, 8), right: integerVal(2) },
  ];

  for (let i = 0; i < g4Compares.length; i += 1) {
    const { left, right } = g4Compares[i];
    const lv = toImproperNum(left) * right.denominator;
    const rv = toImproperNum(right) * left.denominator;
    const sym = lv < rv ? "<" : lv > rv ? ">" : "=";
    const id = `frac-g4-cmp-${i + 1}`;
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "compare",
      prompt: "□にはいる記号（<、=、>）をえらぼう。",
      visual: { kind: "compare", left, right },
      choices: [
        { value: "<", label: "<" },
        { value: "=", label: "=" },
        { value: ">", label: ">" },
      ],
      answer: sym,
      explanation: sym === "="
        ? `どちらも同じ大きさなので = です。`
        : `仮分数や帯分数にそろえてくらべると、${readingOf(left)} ${sym} ${readingOf(right)} です。`,
    });
  }

  // ---------------------------------------------------------------------------
  // Grade 4: Arithmetic (crossing 1, borrowing from mixed numbers)
  // ---------------------------------------------------------------------------
  const g4Arith = [
    { op: "+", left: frac(2, 3), right: frac(2, 3) },
    { op: "+", left: frac(3, 4), right: frac(3, 4) },
    { op: "+", left: frac(3, 5), right: frac(4, 5) },
    { op: "+", left: frac(4, 5), right: frac(3, 5) },
    { op: "+", left: frac(5, 6), right: frac(4, 6) },
    { op: "+", left: frac(4, 7), right: frac(5, 7) },
    { op: "+", left: frac(5, 8), right: frac(6, 8) },
    { op: "+", left: frac(2, 5, 1), right: frac(4, 5) },
    { op: "+", left: frac(3, 4, 1), right: frac(3, 4, 1) },
    { op: "+", left: frac(4, 7, 1), right: frac(5, 7, 2) },
    { op: "-", left: integerVal(1), right: frac(2, 5) },
    { op: "-", left: integerVal(1), right: frac(3, 7) },
    { op: "-", left: integerVal(2), right: frac(3, 4) },
    { op: "-", left: frac(1, 4, 1), right: frac(3, 4) },
    { op: "-", left: frac(1, 5, 1), right: frac(3, 5) },
    { op: "-", left: frac(2, 5, 2), right: frac(4, 5) },
    { op: "-", left: frac(1, 6, 2), right: frac(5, 6) },
    { op: "-", left: frac(2, 7, 3), right: frac(5, 7, 1) },
    { op: "-", left: frac(3, 8, 2), right: frac(7, 8, 1) },
    { op: "-", left: frac(1, 3, 2), right: frac(2, 3, 1) },
  ];

  for (let i = 0; i < g4Arith.length; i += 1) {
    const { op, left, right } = g4Arith[i];
    const d = left.denominator === 1 ? right.denominator : left.denominator;
    const leftNum = (left.whole ?? 0) * d + (left.denominator === 1 ? 0 : left.numerator);
    const rightNum = (right.whole ?? 0) * d + (right.denominator === 1 ? 0 : right.numerator);
    const resNum = op === "+" ? leftNum + rightNum : leftNum - rightNum;
    const w = Math.floor(resNum / d);
    const rem = resNum % d;
    const ans = rem === 0 ? integerVal(w) : frac(rem, d, w);
    const id = `frac-g4-arith-${i + 1}`;
    const distractors = rem === 0
      ? [integerVal(w + 1), integerVal(Math.max(1, w - 1)), frac(1, d, w), frac(d - 1, d, Math.max(0, w - 1))]
      : [
        frac(Math.min(d - 1, rem + 1), d, w),
        frac(Math.max(1, rem - 1), d, w),
        frac(rem, d, w + 1),
        frac(d - rem, d, w),
        frac(rem, d + 1, w),
        frac(rem, d, Math.max(0, w - 1)),
      ];
    questions.push({
      id,
      subject: "fractions",
      mode: "quiz",
      grade: 4,
      questionType: "arithmetic",
      prompt: "計算の答えをえらぼう。",
      visual: { kind: "expression", left, operator: op, right },
      choices: uniqueChoices(ans, distractors, id),
      answer: keyOf(ans),
      explanation: `仮分数になおして計算すると${d}分の${resNum}になり、${readingOf(ans)}です。`,
    });
  }

  return questions;
}

const pack = {
  schemaVersion: 1,
  contentVersion: CONTENT_VERSION,
  subject: "fractions",
  questions: buildQuestions(),
};

const outPath = resolve("public/content/fractions-v1.json");
writeFileSync(outPath, `${JSON.stringify(pack, null, 2)}\n`, "utf8");
console.log(`Generated ${pack.questions.length} fraction questions -> ${outPath}`);
