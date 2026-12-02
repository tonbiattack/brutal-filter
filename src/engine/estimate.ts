import { ageClasses, incomeClasses, prefectureLabel } from "./dataset";
import type { AgeStep, Conditions, Dataset, Estimate, Marital, Sex } from "./types";

/** 就業構造基本調査の「配偶関係」は「総数」と「うち未婚」しか公表していない。 */
function estatMarital(marital: Marital): "any" | "never" {
  return marital === "never" ? "never" : "any";
}

export interface IncomeSplit {
  /** 年収下限以上と確認できる有業者数 */
  atLeast: number;
  /** 有業者総数（所得不詳を含む） */
  employedTotal: number;
  /** 無業者数 */
  nonEmployed: number;
  /** 所得不詳の有業者数 */
  unknown: number;
  /** 年収条件を満たす割合（不詳・無業は満たさないものとして下限） */
  rate: number;
  /** 不詳を同率で按分した場合の割合（上限） */
  rateUpper: number;
}

/**
 * 性別・年齢階級（・婚姻歴）ごとの「年収下限以上」の割合を返す。
 * 分母は 2022 年時点の 15 歳以上人口（有業者＋無業者）。
 */
export function incomeSplit(
  dataset: Dataset,
  sex: Sex,
  ageCode: string,
  marital: Marital,
  incomeMin: number,
): IncomeSplit {
  const key = estatMarital(marital);
  const employed = dataset.employed[sex]?.[ageCode]?.[key];
  const nonEmployed = dataset.nonEmployed[sex]?.[ageCode]?.[key] ?? 0;
  if (!employed) {
    return { atLeast: 0, employedTotal: 0, nonEmployed, unknown: 0, rate: 0, rateUpper: 0 };
  }

  const known = employed.byClass.reduce((sum, value) => sum + value, 0);
  const atLeast = employed.byClass.reduce((sum, value, index) => {
    const cls = incomeClasses[index];
    return cls && cls.min >= incomeMin ? sum + value : sum;
  }, 0);

  const denominator = employed.total + nonEmployed;
  const rate = denominator > 0 ? atLeast / denominator : 0;
  const rateUpper =
    denominator > 0 && known > 0 ? (atLeast * (employed.total / known)) / denominator : rate;

  return {
    atLeast,
    employedTotal: employed.total,
    nonEmployed,
    unknown: employed.unknown,
    rate,
    rateUpper: Math.min(1, rateUpper),
  };
}

/** 「25～39歳」のように、選択した階級の範囲を短く表す。 */
export function ageRangeLabel(from: number, to: number): string {
  const first = ageClasses[from];
  const last = ageClasses[to];
  if (!first || !last) return "";
  if (from === to) return first.label;
  const start = Number(first.label.match(/\d+/)?.[0] ?? 0);
  if (last.code === "85_plus") return `${start}歳以上`;
  const lastStart = Number(last.label.match(/\d+/)?.[0] ?? 0);
  return `${start}～${lastStart + 4}歳`;
}

/**
 * 希望条件に当てはまる人数を推計する。
 *
 * 推計の連鎖:
 *   1. 母数       国勢調査（2020年） 性別×年齢×都道府県別人口          … 実測
 *   2. 婚姻歴     国勢調査（2020年） 婚姻歴別人口                      … 実測
 *   3. 年収       就業構造基本調査（2022年）の所得階層別割合を 2 に適用 … 割合の適用
 *
 * 3 は「同じ性別・年齢（・婚姻歴）なら所得分布は全国共通」という仮定に立つ。
 * 所得不詳と無業者は年収条件を満たさないものとして下限を出し、不詳を按分した上限も併記する。
 */
export function computeEstimate(dataset: Dataset, conditions: Conditions): Estimate {
  const { sex, ageFrom, ageTo, prefecture, marital, incomeMin } = conditions;
  const pref = dataset.census[prefecture];
  const methodNotes: Estimate["methods"] = [];
  const maritalApproximated = marital !== "any" && marital !== "never";

  const steps: AgeStep[] = [];
  let baseTotal = 0;
  let maritalTotal = 0;
  let matchedTotal = 0;
  let matchedUpperTotal = 0;
  let missingCell = false;

  for (let index = ageFrom; index <= ageTo; index += 1) {
    const age = ageClasses[index];
    if (!age) continue;
    const cell = pref?.[sex]?.[age.code];
    if (!cell) {
      missingCell = true;
      continue;
    }
    const split = incomeSplit(dataset, sex, age.code, marital, incomeMin);
    const maritalCount = marital === "any" ? cell.any : cell[marital];
    const matched = maritalCount * split.rate;
    const matchedUpper = maritalCount * split.rateUpper;

    baseTotal += cell.any;
    maritalTotal += maritalCount;
    matchedTotal += matched;
    matchedUpperTotal += matchedUpper;

    steps.push({
      ageCode: age.code,
      ageLabel: age.label,
      base: cell.any,
      maritalCount,
      matched,
      matchedUpper,
      incomeRate: split.rate,
      incomeRateUpper: split.rateUpper,
    });
  }

  const unavailableReason =
    missingCell || baseTotal === 0
      ? "この条件の組み合わせに対応する公的統計の表がありません（算出不可）。"
      : null;

  const percentage = baseTotal > 0 ? (matchedTotal / baseTotal) * 100 : 0;
  const percentageUpper = baseTotal > 0 ? (matchedUpperTotal / baseTotal) * 100 : 0;

  methodNotes.push({
    kind: "measured",
    text: `母数（${baseTotal.toLocaleString("ja-JP")}人）と婚姻歴別の人数は、令和2年国勢調査（2020年）の実測値です。`,
  });
  methodNotes.push({
    kind: "sharing",
    text: `年収の条件は、令和4年就業構造基本調査（2022年）の同じ性別・年齢${
      estatMarital(marital) === "never" ? "・未婚" : ""
    }の所得階層別割合を、母数に掛けて推計しています。`,
  });
  methodNotes.push({
    kind: "assumed",
    text: "都道府県別の所得分布は公表されていないため、全国の割合を一律に適用しています。",
  });
  if (maritalApproximated) {
    methodNotes.push({
      kind: "assumed",
      text: "婚姻歴（有配偶・死別・離別）別の所得分布は公表されていないため、婚姻歴を問わない分布で近似しています。",
    });
  }
  methodNotes.push({
    kind: "assumed",
    text: "所得不詳・無業の人は年収条件を満たさないものとして下限を推計し、不詳を同率で按分した上限も表示します。",
  });

  return {
    conditions,
    ageRangeLabel: ageRangeLabel(ageFrom, ageTo),
    prefectureLabel: prefectureLabel(prefecture),
    base: baseTotal,
    maritalCount: maritalTotal,
    matched: matchedTotal,
    matchedUpper: matchedUpperTotal,
    percentage,
    percentageUpper,
    oneInN: matchedTotal > 0 ? baseTotal / matchedTotal : null,
    steps,
    incomeLabel: incomeMin === 0 ? "指定なし" : `${incomeMin}万円以上`,
    maritalApproximated,
    unavailableReason,
    methods: methodNotes,
  };
}

/** 年収下限を変えたときの推計（感度分析用）。 */
export function sensitivityByIncome(
  dataset: Dataset,
  conditions: Conditions,
  thresholds: readonly number[],
): { min: number; matched: number; percentage: number }[] {
  const base = computeEstimate(dataset, { ...conditions, incomeMin: 0 }).base;
  return thresholds.map((min) => {
    const estimate = computeEstimate(dataset, { ...conditions, incomeMin: min });
    return {
      min,
      matched: estimate.matched,
      percentage: base > 0 ? (estimate.matched / base) * 100 : 0,
    };
  });
}

/** 年齢範囲の端を広げたときの推計（感度分析用）。割合はその範囲の母数に対する割合。 */
export function sensitivityByAge(
  dataset: Dataset,
  conditions: Conditions,
  deltas: readonly number[],
): { delta: number; label: string; matched: number; percentage: number }[] {
  return deltas.map((delta) => {
    const ageFrom = Math.max(0, conditions.ageFrom + delta);
    const ageTo = Math.min(ageClasses.length - 1, conditions.ageTo + delta);
    const estimate = computeEstimate(dataset, { ...conditions, ageFrom, ageTo });
    return {
      delta,
      label: ageRangeLabel(ageFrom, ageTo),
      matched: estimate.matched,
      percentage: estimate.percentage,
    };
  });
}
