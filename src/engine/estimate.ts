import {
  ageClasses,
  heightRangeLabel,
  incomeClasses,
  incomeRangeLabel,
  prefectureListLabel,
} from "./dataset";
import type {
  AgeStep,
  CensusCell,
  Conditions,
  Dataset,
  EmployedCell,
  Estimate,
  IncomeClass,
  Marital,
  NonEmployedCell,
  Sex,
} from "./types";

/** 国勢調査の年齢階級 → 就業構造基本調査の年齢区分（75歳以上は1区分）。 */
export const AGE_TO_ESTAT: Record<string, string> = {
  "15_19": "01",
  "20_24": "02",
  "25_29": "03",
  "30_34": "04",
  "35_39": "05",
  "40_44": "06",
  "45_49": "07",
  "50_54": "08",
  "55_59": "09",
  "60_64": "10",
  "65_69": "11",
  "70_74": "12",
  "75_79": "13",
  "80_84": "13",
  "85_plus": "13",
};

export function maritalCountOf(cell: CensusCell, maritals: Marital[]): number {
  if (maritals.includes("any")) return cell.any;
  return maritals.reduce((sum, marital) => sum + (cell[marital] ?? 0), 0);
}

export function hasApproximatedMarital(maritals: Marital[]): boolean {
  return maritals.some((marital) => marital !== "any" && marital !== "never");
}

export interface IncomeSplit {
  /** 年収の範囲に入ると確認できる有業者数 */
  atLeast: number;
  /** 有業者総数（所得不詳を含む） */
  employedTotal: number;
  /** 無業者数 */
  nonEmployed: number;
  /** 所得不詳の有業者数 */
  unknown: number;
  /** 分母（有業者＋無業者） */
  denominator: number;
  /** 不詳・無業を未達とした割合（下限） */
  rate: number;
  /** 不詳を既知の分布と同じ割合とみなした割合（補正推計） */
  rateCorrected: number;
  /** 不詳者全員が条件を満たすとした割合（理論上限） */
  rateTheoreticalMax: number;
  /** 表が揃っていて推計できるか */
  available: boolean;
  /** 推計できない理由 */
  unavailableReason?: string;
}

function emptySplit(nonEmployed: number, reason: string): IncomeSplit {
  return {
    atLeast: 0,
    employedTotal: 0,
    nonEmployed,
    unknown: 0,
    denominator: nonEmployed,
    rate: 0,
    rateCorrected: 0,
    rateTheoreticalMax: 0,
    available: false,
    unavailableReason: reason,
  };
}

/** 標準正規分布の上側確率 P(Z >= z)。Abramowitz & Stegun 7.1.26 の近似。 */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-a * a);
  return sign * y;
}

export function normalSurvival(value: number, mean: number, sd: number): number {
  if (sd <= 0) return value <= mean ? 1 : 0;
  return 0.5 * (1 - erf((value - mean) / (sd * Math.SQRT2)));
}

export interface HeightSplit {
  /** 身長条件を満たす割合（正規分布を仮定した参考値） */
  rate: number;
  mean: number;
  sd: number;
  available: boolean;
  unavailableReason?: string;
}

/** 仮定シナリオ: 平均値と標準偏差から、指定した身長の範囲に入る割合を正規分布で近似する。 */
export function heightSplit(
  dataset: Dataset,
  sex: Sex,
  ageCode: string,
  heightMin: number,
  heightMax = 0,
): HeightSplit {
  const min = Math.max(0, Math.floor(heightMin || 0));
  let max = Math.max(0, Math.floor(heightMax || 0));
  // 上下限が逆転している場合は入れ替える（UI 側でも防ぐが、計算側でも破綻させない）。
  if (max > 0 && min > 0 && max < min) max = min;
  if (min <= 0 && max <= 0) return { rate: 1, mean: 0, sd: 0, available: true };

  const stat = dataset.meta.height[sex]?.[ageCode];
  if (!stat || stat.n <= 0 || stat.sd <= 0) {
    return {
      rate: 0,
      mean: stat?.mean ?? 0,
      sd: stat?.sd ?? 0,
      available: false,
      unavailableReason: "この性別・年齢の身長の平均・標準偏差が公表されていません。",
    };
  }

  // P(min <= X < max) = P(X >= min) − P(X >= max)
  const upperTailMin = min > 0 ? normalSurvival(min, stat.mean, stat.sd) : 1;
  const upperTailMax = max > 0 ? normalSurvival(max, stat.mean, stat.sd) : 0;
  const rate = Math.min(1, Math.max(0, upperTailMin - upperTailMax));
  return {
    rate,
    mean: stat.mean,
    sd: stat.sd,
    available: true,
  };
}

/** 所得階級が [min, max) に入るか。max が 0 のときは上限なし。 */
function inIncomeRange(cls: IncomeClass, min: number, max: number): boolean {
  if (cls.min < min) return false;
  if (max > 0 && cls.min >= max) return false;
  return true;
}

/** 所得表を引くときの婚姻区分。nonNever は「総数 − うち未婚」で導出する。 */
export type IncomeMaritalClass = "any" | "never" | "nonNever";

/** 選択した婚姻区分を、所得表の区分に対応付ける。 */
export function maritalClassOf(marital: Marital): IncomeMaritalClass {
  if (marital === "any") return "any";
  if (marital === "never") return "never";
  // 有配偶・死別・離別は個別の所得分布が公表されていないため、
  // 「総数 − 未婚」で導出した分布（配偶関係不詳を含む）を使う。
  return "nonNever";
}

interface IncomeSource {
  /** 有業者総数（所得不詳を含む） */
  employedTotal: number;
  /** 所得階級別の有業者数（既知分） */
  byClass: number[];
  /** 所得不詳の有業者数 */
  unknown: number;
  /** 無業者数 */
  nonEmployed: number;
}

const MISSING_INCOME_TABLE = "この地域・性別・年齢の所得表または無業者数が公表されていません。";

function incomeCellFor(
  dataset: Dataset,
  prefecture: string,
  sex: Sex,
  estatAge: string,
  key: "any" | "never",
):
  | { employed: EmployedCell; nonEmployed: NonEmployedCell }
  | { reason: string } {
  const employed = dataset.income[prefecture]?.[sex]?.[estatAge]?.[key];
  const nonEmployed = dataset.nonEmployed[prefecture]?.[sex]?.[estatAge]?.[key];
  if (!employed || !nonEmployed) return { reason: MISSING_INCOME_TABLE };
  if (employed.flags.suppressed > 0 || nonEmployed.flags.suppressed > 0) {
    return { reason: "原表で値が秘匿（X）されているため推計できません。" };
  }
  if (employed.flags.missing > 0 || nonEmployed.flags.missing > 0) {
    return { reason: "原表に欠測があるため推計できません。" };
  }
  return { employed, nonEmployed };
}

/**
 * 婚姻区分ごとの有業者・無業者の内訳を得る。
 * nonNever は「総数 − うち未婚」の差で導出するため、配偶関係不詳を含み、原表の丸めの影響を受ける。
 */
function incomeSource(
  dataset: Dataset,
  prefecture: string,
  sex: Sex,
  ageCode: string,
  maritalClass: IncomeMaritalClass,
): { source?: IncomeSource; reason?: string } {
  const estatAge = AGE_TO_ESTAT[ageCode];
  if (!estatAge) return { reason: `年齢区分 ${ageCode} に対応する所得表がありません。` };

  if (maritalClass !== "nonNever") {
    const cell = incomeCellFor(dataset, prefecture, sex, estatAge, maritalClass);
    if ("reason" in cell) return cell;
    return {
      source: {
        employedTotal: cell.employed.total,
        byClass: [...cell.employed.byClass],
        unknown: cell.employed.unknown,
        nonEmployed: cell.nonEmployed.count,
      },
    };
  }

  const whole = incomeCellFor(dataset, prefecture, sex, estatAge, "any");
  const never = incomeCellFor(dataset, prefecture, sex, estatAge, "never");
  if ("reason" in whole || "reason" in never) {
    const reason = "reason" in whole ? whole.reason : "reason" in never ? never.reason : undefined;
    return {
      reason:
        reason ??
        "未婚別の所得分布が公表されていないため、未婚以外の分布を導出できません。",
    };
  }

  const employedTotal = Math.max(0, whole.employed.total - never.employed.total);
  const byClass = whole.employed.byClass.map((value, index) =>
    Math.max(0, value - (never.employed.byClass[index] ?? 0)),
  );
  const known = byClass.reduce((sum, value) => sum + value, 0);
  return {
    source: {
      employedTotal,
      byClass,
      unknown: Math.max(0, employedTotal - known),
      nonEmployed: Math.max(0, whole.nonEmployed.count - never.nonEmployed.count),
    },
  };
}

/**
 * 地域・性別・年齢区分・婚姻区分ごとの「年収の範囲に入る」割合を返す。
 * 分母は同じ区分の有業者（不詳を含む）＋無業者。
 */
export function incomeSplit(
  dataset: Dataset,
  prefecture: string,
  sex: Sex,
  ageCode: string,
  maritalClass: IncomeMaritalClass,
  incomeMin: number,
  incomeMax: number,
): IncomeSplit {
  const { source, reason } = incomeSource(dataset, prefecture, sex, ageCode, maritalClass);
  if (!source) return emptySplit(0, reason ?? MISSING_INCOME_TABLE);

  const { employedTotal, byClass, unknown, nonEmployed } = source;
  const denominator = employedTotal + nonEmployed;
  const known = byClass.reduce((sum, value) => sum + value, 0);

  if (denominator <= 0) {
    return emptySplit(nonEmployed, "母数が0のため推計できません。");
  }
  if (known <= 0) {
    // 総数だけ公表され、所得階級の内訳がすべて「-」の小規模セル。
    return emptySplit(nonEmployed, "所得階級の内訳が公表されていないため推計できません。");
  }
  if (incomeMin <= 0 && incomeMax <= 0) {
    return {
      atLeast: known,
      employedTotal,
      nonEmployed,
      unknown,
      denominator,
      rate: 1,
      rateCorrected: 1,
      rateTheoreticalMax: 1,
      available: true,
    };
  }

  const atLeast = byClass.reduce((sum, value, index) => {
    const cls: IncomeClass | undefined = incomeClasses[index];
    return cls && inIncomeRange(cls, incomeMin, incomeMax) ? sum + value : sum;
  }, 0);

  const rate = atLeast / denominator;
  // 丸めで階級合計が総数をわずかに上回ることがあるため、既知数は総数で頭打ちにする。
  const knownCapped = Math.min(known, employedTotal);
  const rateCorrected = knownCapped > 0 ? (atLeast * (employedTotal / knownCapped)) / denominator : rate;
  const rateTheoreticalMax = Math.min(1, (atLeast + unknown) / denominator);

  return {
    atLeast,
    employedTotal,
    nonEmployed,
    unknown,
    denominator,
    rate,
    rateCorrected: Math.min(1, rateCorrected),
    rateTheoreticalMax,
    available: true,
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

function normalizePrefectures(prefectures: string[]): string[] {
  if (prefectures.includes("00000")) return ["00000"];
  const unique = [...new Set(prefectures)];
  return unique.length > 0 ? unique : ["00000"];
}

function normalizeMaritals(maritals: Marital[]): Marital[] {
  if (maritals.includes("any") || maritals.length === 0) return ["any"];
  return [...new Set(maritals)];
}

/**
 * 希望条件に当てはまる人数を推計する。
 *
 * 推計の連鎖:
 *   1. 母数       国勢調査（2020年） 性別×年齢×都道府県別人口          … 実測
 *   2. 婚姻歴     国勢調査（2020年） 婚姻歴別人口                      … 実測
 *   3. 年収       就業構造基本調査（2022年・地域編）の所得階層別割合を 2 に適用 … 割合の適用
 *
 * 都道府県を複数選んだ場合は、地域ごとの実測割合を掛けてから合計する（割合の単純平均はしない）。
 */
export function computeEstimate(dataset: Dataset, conditions: Conditions): Estimate {
  const { sex, ageFrom, ageTo } = conditions;
  const prefectures = normalizePrefectures(conditions.prefectures);
  const maritals = normalizeMaritals(conditions.maritals);
  const methodNotes: Estimate["methods"] = [];
  const maritalApproximated = hasApproximatedMarital(maritals);
  // 年収の上下限は URL・UI と同じ規則で正規化する（逆転は入れ替え、同値は下限のみ）。
  let incomeMin = Math.max(0, conditions.incomeMin);
  let incomeMax = Math.max(0, conditions.incomeMax);
  if (incomeMax > 0 && incomeMin > incomeMax) {
    [incomeMin, incomeMax] = [incomeMax, incomeMin];
  } else if (incomeMax > 0 && incomeMin === incomeMax) {
    incomeMax = 0;
  }
  const incomeApplied = incomeMin > 0 || incomeMax > 0;
  const heightApplied =
    (conditions.heightMin ?? 0) > 0 || (conditions.heightMax ?? 0) > 0;
  // 上下限が逆転していたら入れ替える（UI・URL側でも正規化するが、計算側でも破綻させない）。
  const rawMin = Math.max(0, conditions.heightMin ?? 0);
  const rawMax = Math.max(0, conditions.heightMax ?? 0);
  const heightMin = rawMax > 0 && rawMin > rawMax ? rawMax : rawMin;
  const heightMax = rawMax > 0 && rawMin > rawMax ? rawMin : rawMax;

  const steps: AgeStep[] = [];
  let baseTotal = 0;
  let maritalTotal = 0;
  let matchedTotal = 0;
  let matchedCorrectedTotal = 0;
  let matchedMaxTotal = 0;
  const baseUnavailableReasons: string[] = [];
  let anyCensusMissing = false;
  let incomeUnavailableReason: string | null = null;
  let heightUnavailableReason: string | null = null;
  let oldestIncomeApproximation = false;

  for (let index = ageFrom; index <= ageTo; index += 1) {
    const age = ageClasses[index];
    if (!age) continue;

    let base = 0;
    let maritalCount = 0;
    let missingCensus = false;

    for (const prefecture of prefectures) {
      const cell = dataset.census[prefecture]?.[sex]?.[age.code];
      if (!cell) {
        missingCensus = true;
        continue;
      }
      base += cell.any;
      maritalCount += maritalCountOf(cell, maritals);
    }

    if (missingCensus) {
      anyCensusMissing = true;
      baseUnavailableReasons.push(
        `${age.label}：選択した都道府県の一部で国勢調査の値がありません。`,
      );
      continue;
    }

    // 母数と婚姻歴は所得表の有無に関係なく実測値を保持する。
    baseTotal += base;
    maritalTotal += maritalCount;

    const height = heightSplit(dataset, sex, age.code, heightMin, heightMax);
    const heightOk = height.available;
    if (heightApplied && !heightOk) {
      heightUnavailableReason =
        heightUnavailableReason ??
        `${age.label}：${height.unavailableReason ?? "身長の平均・標準偏差が公表されていません。"}`;
    }

    // 所得条件は身長の可否と独立に計算し、年収までの有効な推計として保持する。
    let incomeOk = true;
    let ageIncomeReason: string | null = null;
    let rateSum = maritalCount;
    let correctedSum = maritalCount;
    let maxSum = maritalCount;
    let incomeRate = 1;
    let incomeRateCorrected = 1;
    let incomeRateMax = 1;

    if (incomeApplied) {
      let rateWeighted = 0;
      let correctedWeighted = 0;
      let maxWeighted = 0;
      // 選択された婚姻区分ごとに、対応する所得分布（未婚／未婚を除く／総数）を掛ける。
      const classes = [...new Set(maritals.map(maritalClassOf))];
      for (const prefecture of prefectures) {
        const cell = dataset.census[prefecture]?.[sex]?.[age.code];
        if (!cell) continue;
        const splits = new Map<IncomeMaritalClass, IncomeSplit>();
        for (const maritalClass of classes) {
          const split = incomeSplit(
            dataset,
            prefecture,
            sex,
            age.code,
            maritalClass,
            incomeMin,
            incomeMax,
          );
          if (!split.available) {
            ageIncomeReason =
              split.unavailableReason ?? `${age.label}の所得分布が公表されていません。`;
            break;
          }
          splits.set(maritalClass, split);
        }
        if (ageIncomeReason) break;
        for (const marital of maritals) {
          const count = marital === "any" ? cell.any : (cell[marital] ?? 0);
          if (count <= 0) continue;
          const split = splits.get(maritalClassOf(marital));
          if (!split) continue;
          rateWeighted += count * split.rate;
          correctedWeighted += count * split.rateCorrected;
          maxWeighted += count * split.rateTheoreticalMax;
        }
        if (AGE_TO_ESTAT[age.code] === "13") oldestIncomeApproximation = true;
      }

      if (ageIncomeReason) {
        incomeOk = false;
        incomeUnavailableReason = incomeUnavailableReason ?? `${age.label}：${ageIncomeReason}`;
        rateSum = 0;
        correctedSum = 0;
        maxSum = 0;
        incomeRate = 0;
        incomeRateCorrected = 0;
        incomeRateMax = 0;
      } else {
        rateSum = rateWeighted;
        correctedSum = correctedWeighted;
        maxSum = maxWeighted;
        incomeRate = maritalCount > 0 ? rateWeighted / maritalCount : 0;
        incomeRateCorrected = maritalCount > 0 ? correctedWeighted / maritalCount : 0;
        incomeRateMax = maritalCount > 0 ? maxWeighted / maritalCount : 0;
      }
    }

    // 身長か所得のどちらかが欠測なら、その年齢は合計に入れない（0人と誤読させない）。
    const ageComplete = heightOk && incomeOk;
    const factor = ageComplete ? height.rate : 0;
    const matched = rateSum * factor;
    const matchedCorrected = correctedSum * factor;
    const matchedMax = maxSum * factor;

    if (ageComplete) {
      matchedTotal += matched;
      matchedCorrectedTotal += matchedCorrected;
      matchedMaxTotal += matchedMax;
    }

    steps.push({
      ageCode: age.code,
      ageLabel: age.label,
      base,
      maritalCount,
      matched,
      matchedCorrected,
      matchedTheoreticalMax: matchedMax,
      incomeRate,
      incomeRateCorrected,
      incomeRateTheoreticalMax: incomeRateMax,
      heightRate: heightOk ? height.rate : 0,
      heightAvailable: heightOk,
      heightUnavailableReason: heightOk ? null : (height.unavailableReason ?? null),
      incomeAvailable: incomeOk,
      incomeUnavailableReason: ageIncomeReason,
    });
  }

  const incomeUnavailable = incomeUnavailableReason !== null;
  const heightUnavailable = heightUnavailableReason !== null;

  let unavailableReason: string | null = null;
  if (baseTotal === 0) {
    unavailableReason = baseUnavailableReasons[0] ?? "この条件に該当する母数が0人のため、割合を算出できません。";
  }

  const pct = (value: number) => (baseTotal > 0 ? (value / baseTotal) * 100 : 0);
  const baseUnavailable = anyCensusMissing;
  const baseUnavailableReason = baseUnavailable ? (baseUnavailableReasons[0] ?? null) : null;
  const complete =
    unavailableReason === null && !baseUnavailable && !incomeUnavailable && !heightUnavailable;

  methodNotes.push({
    kind: "measured",
    text: `母数（${baseTotal.toLocaleString("ja-JP")}人）と婚姻歴別の人数は、令和2年国勢調査（2020年）の実測値です。`,
  });
  if (incomeApplied) {
    methodNotes.push({
      kind: "sharing",
      text: `年収の条件は、令和4年就業構造基本調査（2022年）の同じ都道府県・性別・年齢・婚姻区分の所得階層別割合を、母数に掛けて推計しています。未婚は「うち未婚」、有配偶・死別・離別は「総数 − うち未婚」の分布を使い、婚姻区分ごとに掛けてから合計します。都道府県を複数選んだ場合は、地域ごとの割合を掛けてから合計しています。`,
    });
    methodNotes.push({
      kind: "assumed",
      text: "所得不詳と無業の人は、下限では条件を満たさないものとしています。補正推計は不詳を既知と同じ割合、理論上限は不詳者全員が条件を満たすと仮定した値で、いずれも信頼区間ではありません。",
    });
    if (oldestIncomeApproximation) {
      methodNotes.push({
        kind: "assumed",
        text: "75歳以上は就業構造基本調査の所得分布が「75歳以上」の1区分しかないため、75〜79歳・80〜84歳・85歳以上に同じ割合を適用しています。",
      });
    }
    if (maritalApproximated) {
      methodNotes.push({
        kind: "assumed",
        text: "有配偶・死別・離別は個別の所得分布が公表されていないため、「総数 − うち未婚」で導出した分布（配偶関係不詳を含む）で近似しています。原表は100人単位に丸められているため、差し引きの誤差を含みます。",
      });
    }
    if (incomeUnavailable) {
      methodNotes.push({
        kind: "unavailable",
        text: `一部の年齢階級で所得推計ができないため、年収を含む合計は算出できません（${incomeUnavailableReason}）。`,
      });
    }
  } else {
    methodNotes.push({
      kind: "measured",
      text: "年収の条件は指定されていないため、所得の推計は行わず、婚姻歴までの実測値をそのまま表示しています。",
    });
  }
  if (heightApplied) {
    methodNotes.push({
      kind: "assumed",
      text: `身長条件は、令和6年国民健康・栄養調査の性別・年齢階級別の平均値と標準偏差から、正規分布を仮定して範囲に入る割合を出した参考値です（${heightRangeLabel(heightMin, heightMax)}）。実測の身長分布ではなく、年収・婚姻歴との相関も考慮していません。`,
    });
    if (heightUnavailable) {
      methodNotes.push({
        kind: "unavailable",
        text: `一部の年齢階級で身長の平均・標準偏差が使えないため、身長を含む合計は算出できません（${heightUnavailableReason}）。`,
      });
    }
  }
  methodNotes.push({
    kind: "assumed",
    text: "2022年の割合を2020年の人口に適用しているため、年代のずれと、原表の100人単位の丸めの影響を受けます。表示は100人単位に丸めています。",
  });
  if (baseUnavailable) {
    methodNotes.push({
      kind: "unavailable",
      text: `一部の地域・年齢で国勢調査の値が欠けているため、母数を確定できません（${baseUnavailableReason}）。`,
    });
  }

  return {
    conditions: { ...conditions, prefectures, maritals, incomeMin, incomeMax },
    ageRangeLabel: ageRangeLabel(ageFrom, ageTo),
    prefectureLabel: prefectureListLabel(prefectures),
    base: baseTotal,
    maritalCount: maritalTotal,
    matched: matchedTotal,
    matchedCorrected: matchedCorrectedTotal,
    matchedTheoreticalMax: matchedMaxTotal,
    percentage: pct(matchedTotal),
    percentageCorrected: pct(matchedCorrectedTotal),
    percentageTheoreticalMax: pct(matchedMaxTotal),
    oneInN: matchedTotal > 0 ? baseTotal / matchedTotal : null,
    steps,
    incomeLabel: incomeRangeLabel(incomeMin, incomeMax),
    maritalApproximated,
    incomeApplied,
    heightApplied,
    unavailableReason,
    baseUnavailable,
    baseUnavailableReason,
    incomeUnavailable,
    incomeUnavailableReason,
    heightUnavailable,
    heightUnavailableReason,
    complete,
    methods: methodNotes,
  };
}

/** 年収下限を変えたときの推計（感度分析用）。算出不可の行は available=false で返す。 */
export function sensitivityByIncome(
  dataset: Dataset,
  conditions: Conditions,
  thresholds: readonly number[],
): { min: number; matched: number; percentage: number; available: boolean; reason: string | null }[] {
  const max = Math.max(0, conditions.incomeMax);
  const current = Math.max(0, conditions.incomeMin);
  // 上限があるときは、下限が上限以上になる行を作らない。現在の条件は必ず比較表に含める。
  const mins = [...new Set([...thresholds.filter((min) => min >= 0), current])]
    .filter((min) => max <= 0 || min < max)
    .sort((a, b) => a - b);

  return mins.map((min) => {
    const estimate = computeEstimate(dataset, { ...conditions, incomeMin: min });
    // 画面・書き出しと同じ丸めに揃える（所得・身長の割合を掛けた値は100人単位）。
    const scaled = estimate.incomeApplied || estimate.heightApplied;
    const matched = scaled ? Math.round(estimate.matched / 100) * 100 : estimate.matched;
    return {
      min,
      matched,
      percentage: estimate.base > 0 ? (matched / estimate.base) * 100 : 0,
      available: estimate.complete,
      reason:
        estimate.unavailableReason ??
        estimate.baseUnavailableReason ??
        estimate.incomeUnavailableReason ??
        estimate.heightUnavailableReason,
    };
  });
}

/**
 * 年齢範囲を1階級ずつ広げる／狭める（感度分析用）。
 * 平行移動ではなく、下端と上端を対称に動かす。
 */
export function sensitivityByAge(
  dataset: Dataset,
  conditions: Conditions,
): {
  key: "narrow" | "base" | "wide";
  label: string;
  matched: number;
  percentage: number;
  available: boolean;
  reason: string | null;
}[] {
  const { ageFrom, ageTo } = conditions;
  const last = ageClasses.length - 1;
  const variants: { key: "narrow" | "base" | "wide"; from: number; to: number }[] = [];

  if (ageFrom + 1 <= ageTo - 1) {
    variants.push({ key: "narrow", from: ageFrom + 1, to: ageTo - 1 });
  }
  variants.push({ key: "base", from: ageFrom, to: ageTo });
  // 上下の両端を同時に動かせるときだけ「広げる」を出す（端では非対称になるため出さない）。
  if (ageFrom - 1 >= 0 && ageTo + 1 <= last) {
    variants.push({ key: "wide", from: ageFrom - 1, to: ageTo + 1 });
  }

  return variants.map(({ key, from, to }) => {
    const estimate = computeEstimate(dataset, { ...conditions, ageFrom: from, ageTo: to });
    const scaled = estimate.incomeApplied || estimate.heightApplied;
    const matched = scaled ? Math.round(estimate.matched / 100) * 100 : estimate.matched;
    return {
      key,
      label: ageRangeLabel(from, to),
      matched,
      percentage: estimate.base > 0 ? (matched / estimate.base) * 100 : 0,
      available: estimate.complete,
      reason:
        estimate.unavailableReason ??
        estimate.baseUnavailableReason ??
        estimate.incomeUnavailableReason ??
        estimate.heightUnavailableReason,
    };
  });
}
