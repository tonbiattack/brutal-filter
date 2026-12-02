import { ageClasses, incomeClasses, prefectureLabel } from "./dataset";
import type {
  AgeStep,
  Conditions,
  Dataset,
  Estimate,
  IncomeClass,
  Marital,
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

/** 就業構造基本調査の「配偶関係」は「総数」と「うち未婚」しか公表していない。 */
export function incomeMarital(marital: Marital): "any" | "never" {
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

/**
 * 地域・性別・年齢区分（・婚姻歴）ごとの「年収下限以上」の割合を返す。
 * 分母は同じ地域・性別・年齢区分の 15 歳以上人口（有業者＋無業者）。
 */
export function incomeSplit(
  dataset: Dataset,
  prefecture: string,
  sex: Sex,
  ageCode: string,
  marital: Marital,
  incomeMin: number,
): IncomeSplit {
  const estatAge = AGE_TO_ESTAT[ageCode];
  if (!estatAge) {
    return emptySplit(0, `年齢区分 ${ageCode} に対応する所得表がありません。`);
  }
  const key = incomeMarital(marital);
  const employed = dataset.income[prefecture]?.[sex]?.[estatAge]?.[key];
  const nonEmployedCell = dataset.nonEmployed[prefecture]?.[sex]?.[estatAge]?.[key];

  if (!employed || !nonEmployedCell) {
    return emptySplit(0, "この地域・性別・年齢の所得表または無業者数が公表されていません。");
  }
  if (employed.flags.suppressed > 0 || nonEmployedCell.flags.suppressed > 0) {
    return emptySplit(nonEmployedCell.count, "原表で値が秘匿（X）されているため推計できません。");
  }
  if (employed.flags.missing > 0 || nonEmployedCell.flags.missing > 0) {
    return emptySplit(nonEmployedCell.count, "原表に欠測があるため推計できません。");
  }

  const employedTotal = employed.total;
  const nonEmployed = nonEmployedCell.count;
  const denominator = employedTotal + nonEmployed;
  const known = employed.byClass.reduce((sum, value) => sum + value, 0);

  if (denominator <= 0) {
    return emptySplit(nonEmployed, "母数が0のため推計できません。");
  }
  if (known <= 0) {
    // 総数だけ公表され、所得階級の内訳がすべて「-」の小規模セル。
    return emptySplit(nonEmployed, "所得階級の内訳が公表されていないため推計できません。");
  }
  if (incomeMin <= 0) {
    return {
      atLeast: known,
      employedTotal,
      nonEmployed,
      unknown: employed.unknown,
      denominator,
      rate: 1,
      rateCorrected: 1,
      rateTheoreticalMax: 1,
      available: true,
    };
  }

  const atLeast = employed.byClass.reduce((sum, value, index) => {
    const cls: IncomeClass | undefined = incomeClasses[index];
    return cls && cls.min >= incomeMin ? sum + value : sum;
  }, 0);

  const rate = atLeast / denominator;
  // 丸めで階級合計が総数をわずかに上回ることがあるため、既知数は総数で頭打ちにする。
  const knownCapped = Math.min(known, employedTotal);
  const rateCorrected =
    knownCapped > 0 ? (atLeast * (employedTotal / knownCapped)) / denominator : rate;
  const rateTheoreticalMax = Math.min(1, (atLeast + employed.unknown) / denominator);

  return {
    atLeast,
    employedTotal,
    nonEmployed,
    unknown: employed.unknown,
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

/**
 * 希望条件に当てはまる人数を推計する。
 *
 * 推計の連鎖:
 *   1. 母数       国勢調査（2020年） 性別×年齢×都道府県別人口          … 実測
 *   2. 婚姻歴     国勢調査（2020年） 婚姻歴別人口                      … 実測
 *   3. 年収       就業構造基本調査（2022年・地域編）の所得階層別割合を 2 に適用 … 割合の適用
 *
 * 3 は同じ地域・性別・年齢区分の実測割合。所得不詳と無業者は下限では未達、
 * 補正推計では既知と同じ割合、理論上限では全員が条件を満たすものとして扱う。
 * いずれも信頼区間ではない。
 */
export function computeEstimate(dataset: Dataset, conditions: Conditions): Estimate {
  const { sex, ageFrom, ageTo, prefecture, marital, incomeMin } = conditions;
  const pref = dataset.census[prefecture];
  const methodNotes: Estimate["methods"] = [];
  const maritalApproximated = marital !== "any" && marital !== "never";
  const incomeApplied = incomeMin > 0;

  const steps: AgeStep[] = [];
  let baseTotal = 0;
  let maritalTotal = 0;
  let matchedTotal = 0;
  let matchedCorrectedTotal = 0;
  let matchedMaxTotal = 0;
  const baseUnavailableReasons: string[] = [];
  let incomeUnavailableReason: string | null = null;
  let oldestIncomeApproximation = false;

  for (let index = ageFrom; index <= ageTo; index += 1) {
    const age = ageClasses[index];
    if (!age) continue;
    const cell = pref?.[sex]?.[age.code];
    if (!cell) {
      baseUnavailableReasons.push("この都道府県・性別・年齢の国勢調査の値がありません。");
      continue;
    }

    const maritalCount = marital === "any" ? cell.any : cell[marital];
    // 母数と婚姻歴は所得表の有無に関係なく実測値を保持する。
    baseTotal += cell.any;
    maritalTotal += maritalCount;

    if (!incomeApplied) {
      matchedTotal += maritalCount;
      matchedCorrectedTotal += maritalCount;
      matchedMaxTotal += maritalCount;
      steps.push({
        ageCode: age.code,
        ageLabel: age.label,
        base: cell.any,
        maritalCount,
        matched: maritalCount,
        matchedCorrected: maritalCount,
        matchedTheoreticalMax: maritalCount,
        incomeRate: 1,
        incomeRateCorrected: 1,
        incomeRateTheoreticalMax: 1,
        incomeAvailable: true,
        incomeUnavailableReason: null,
      });
      continue;
    }

    const split = incomeSplit(dataset, prefecture, sex, age.code, marital, incomeMin);
    if (!split.available) {
      // この年齢だけ所得推計ができない。部分集計を完全な答えとして扱わない。
      const reason = split.unavailableReason ?? `${age.label}の所得分布が公表されていません。`;
      incomeUnavailableReason = incomeUnavailableReason ?? `${age.label}：${reason}`;
      steps.push({
        ageCode: age.code,
        ageLabel: age.label,
        base: cell.any,
        maritalCount,
        matched: 0,
        matchedCorrected: 0,
        matchedTheoreticalMax: 0,
        incomeRate: 0,
        incomeRateCorrected: 0,
        incomeRateTheoreticalMax: 0,
        incomeAvailable: false,
        incomeUnavailableReason: reason,
      });
      continue;
    }

    if (AGE_TO_ESTAT[age.code] === "13") oldestIncomeApproximation = true;

    const matched = maritalCount * split.rate;
    const matchedCorrected = maritalCount * split.rateCorrected;
    const matchedMax = maritalCount * split.rateTheoreticalMax;

    matchedTotal += matched;
    matchedCorrectedTotal += matchedCorrected;
    matchedMaxTotal += matchedMax;

    steps.push({
      ageCode: age.code,
      ageLabel: age.label,
      base: cell.any,
      maritalCount,
      matched,
      matchedCorrected,
      matchedTheoreticalMax: matchedMax,
      incomeRate: split.rate,
      incomeRateCorrected: split.rateCorrected,
      incomeRateTheoreticalMax: split.rateTheoreticalMax,
      incomeAvailable: true,
      incomeUnavailableReason: null,
    });
  }

  const incomeUnavailable = incomeUnavailableReason !== null;

  let unavailableReason: string | null = null;
  if (baseTotal === 0) {
    unavailableReason =
      baseUnavailableReasons[0] ?? "この条件に該当する母数が0人のため、割合を算出できません。";
  }

  const pct = (value: number) => (baseTotal > 0 ? (value / baseTotal) * 100 : 0);
  const complete = unavailableReason === null && !incomeUnavailable;

  methodNotes.push({
    kind: "measured",
    text: `母数（${baseTotal.toLocaleString("ja-JP")}人）と婚姻歴別の人数は、令和2年国勢調査（2020年）の実測値です。`,
  });
  if (incomeApplied) {
    methodNotes.push({
      kind: "sharing",
      text: `年収の条件は、令和4年就業構造基本調査（2022年）の同じ都道府県・性別・年齢${
        incomeMarital(marital) === "never" ? "・未婚" : ""
      }の所得階層別割合を、母数に掛けて推計しています。`,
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
        text: "有配偶・死別・離別の所得分布は公表されていないため、婚姻歴を問わない分布で近似しています。",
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
  methodNotes.push({
    kind: "assumed",
    text: "2022年の割合を2020年の人口に適用しているため、年代のずれと、原表の100人単位の丸めの影響を受けます。表示は100人単位に丸めています。",
  });

  return {
    conditions,
    ageRangeLabel: ageRangeLabel(ageFrom, ageTo),
    prefectureLabel: prefectureLabel(prefecture),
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
    incomeLabel: incomeMin === 0 ? "指定なし" : `${incomeMin}万円以上`,
    maritalApproximated,
    incomeApplied,
    unavailableReason,
    incomeUnavailable,
    incomeUnavailableReason,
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
  return thresholds.map((min) => {
    const estimate = computeEstimate(dataset, { ...conditions, incomeMin: min });
    return {
      min,
      matched: estimate.matched,
      percentage: estimate.percentage,
      available: estimate.complete,
      reason: estimate.unavailableReason ?? estimate.incomeUnavailableReason,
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
    return {
      key,
      label: ageRangeLabel(from, to),
      matched: estimate.matched,
      percentage: estimate.percentage,
      available: estimate.complete,
      reason: estimate.unavailableReason ?? estimate.incomeUnavailableReason,
    };
  });
}
