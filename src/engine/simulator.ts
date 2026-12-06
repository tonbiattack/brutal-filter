import { ageClasses, prefectureLabel } from "./dataset";
import { normalSurvival } from "./estimate";
import type { Dataset, Marital, Sex } from "./types";

/** 自分の婚姻歴。婚活の対象になるのは配偶者のいない人だけなので、有配偶は選べない。 */
export type SelfMarital = "never" | "widowed" | "divorced";

export const SELF_MARITAL_CHOICES: { value: SelfMarital; label: string }[] = [
  { value: "never", label: "未婚" },
  { value: "widowed", label: "死別" },
  { value: "divorced", label: "離別" },
];

export const MIN_SELF_AGE = 18;
export const MAX_SELF_AGE = 79;

export interface SelfProfile {
  sex: Sex;
  age: number;
  prefecture: string;
  /** 万円。0 は「収入なし」として扱う。 */
  income: number;
  height: number;
  marital: SelfMarital;
  /** 婚活期間（月数）。0 は期間を設定していない状態。 */
  months: number;
}

export const DEFAULT_SELF: SelfProfile = {
  sex: "male",
  age: 30,
  prefecture: "13000",
  income: 500,
  height: 170,
  marital: "never",
  months: 12,
};

/** 年齢（各歳）から国勢調査の5歳階級コードを返す。対応しない年齢は null。 */
export function censusAgeCodeFor(age: number): string | null {
  if (!Number.isFinite(age) || age < 15 || age > 120) return null;
  for (const ageClass of ageClasses) {
    const code = ageClass.code;
    if (code === "85_plus") return age >= 85 ? code : null;
    const [from, to] = code.split("_").map(Number);
    if (age >= from && age <= to) return code;
  }
  return null;
}

function estatAgeCodeFor(ageCode: string): string | null {
  const map: Record<string, string> = {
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
  return map[ageCode] ?? null;
}

export type PositionKind = "measured" | "assumed" | "unavailable";

export interface PositionStat {
  kind: PositionKind;
  /** 自分より下にいる割合（0〜1）。算出できないときは null。 */
  percentile: number | null;
  /** 表示用の「約◯%」。 */
  headline: string;
  detail: string;
  /** 比較対象と分母の説明。 */
  denominator: string;
  source: string;
  reason?: string;
}

const noStat = (reason: string, detail: string): PositionStat => ({
  kind: "unavailable",
  percentile: null,
  headline: "算出不可",
  detail,
  denominator: "—",
  source: "—",
  reason,
});

/**
 * 同年代・同性・同一都道府県の有業者の所得分布のどこに自分がいるかを返す。
 * 所得階級の中では一様に分布していると仮定して線形に補間する。
 * 分母は所得階級が判明している有業者で、不詳・無業者は含めない。
 */
export function incomePosition(dataset: Dataset, self: SelfProfile): PositionStat {
  const ageCode = censusAgeCodeFor(self.age);
  if (!ageCode) {
    return noStat("年齢が集計区分の範囲外です。", "15〜120歳の範囲で入力してください。");
  }
  const estatCode = estatAgeCodeFor(ageCode);
  const cell = estatCode
    ? dataset.income[self.prefecture]?.[self.sex]?.[estatCode]?.any
    : undefined;
  if (!cell) {
    return noStat(
      "この都道府県・性別・年齢の所得分布が公表されていません。",
      "所得の位置づけは、所得階級別の有業者数が公表されている範囲でのみ表示できます。",
    );
  }
  if (cell.flags.missing || cell.flags.suppressed) {
    return noStat(
      "この区分の所得階級が秘匿または欠測です。",
      "原表で値が秘匿（X）または欠測のため、分布を復元できません。",
    );
  }
  const known = cell.byClass.reduce((sum, value) => sum + value, 0);
  if (known <= 0) {
    return noStat(
      "所得階級の内訳が公表されていません。",
      "有業者数はありますが、所得階級別の内訳がないため位置づけを出せません。",
    );
  }

  let below = 0;
  for (let index = 0; index < cell.byClass.length; index += 1) {
    const incomeClass = dataset.meta.incomeClasses[index];
    const count = cell.byClass[index];
    if (!incomeClass || count <= 0) continue;
    if (self.income <= incomeClass.min) break;
    if (incomeClass.max === null) {
      below += count;
      break;
    }
    if (self.income >= incomeClass.max) {
      below += count;
      continue;
    }
    // 階級の内側：一様分布と仮定して按分する
    const width = incomeClass.max - incomeClass.min;
    below += (count * (self.income - incomeClass.min)) / width;
    break;
  }

  const percentile = Math.max(0, Math.min(1, below / known));
  const percent = Math.round(percentile * 100);
  return {
    kind: "measured",
    percentile,
    headline: `約${percent}%`,
    detail:
      percent === 0
        ? "同じ区分の有業者のうち、あなたより収入が低い人はごくわずかです。"
        : `同じ区分の有業者のうち、約${percent}%があなたより低い収入です。`,
    denominator: `${prefectureLabel(self.prefecture)}・${self.sex === "male" ? "男性" : "女性"}・${self.age}歳（${ageCode.replace("_", "〜").replace("85〜plus", "85歳以上")}）の有業者のうち、所得階級が判明している人`,
    source: "令和4年就業構造基本調査 第23表（10歳刻みの年齢区分）",
  };
}

/** 同年代・同性の身長分布（平均・標準偏差）から、自分より低い人の割合を返す。 */
export function heightPosition(dataset: Dataset, self: SelfProfile): PositionStat {
  const ageCode = censusAgeCodeFor(self.age);
  if (!ageCode) {
    return noStat("年齢が集計区分の範囲外です。", "15〜120歳の範囲で入力してください。");
  }
  const stat = dataset.meta.height[self.sex]?.[ageCode];
  if (!stat || stat.n <= 0 || stat.sd <= 0) {
    return noStat(
      "この性別・年齢の身長の平均・標準偏差が公表されていません。",
      "身長の位置づけは、平均値と標準偏差が公表されている年齢階級でのみ表示できます。",
    );
  }
  // normalSurvival は P(X ≥ h) なので、下位割合はその補数
  const percentile = Math.min(1, Math.max(0, 1 - normalSurvival(self.height, stat.mean, stat.sd)));
  const percent = Math.round(percentile * 100);
  return {
    kind: "assumed",
    percentile,
    headline: `約${percent}%`,
    detail: `同じ性別・年齢の平均 ${stat.mean.toFixed(1)}cm・標準偏差 ${stat.sd.toFixed(1)}cm の正規分布を仮定すると、約${percent}%があなたより低い身長です。`,
    denominator: `${self.sex === "male" ? "男性" : "女性"}・${ageCode.replace("_", "〜")}の身長（平均・標準偏差）`,
    source: "令和6年国民健康・栄養調査 第14表（正規分布を仮定した参考値）",
  };
}

export interface NeverShare {
  available: boolean;
  share: number | null;
  base: number;
  reason?: string;
}

/** 同年代・同性・同一都道府県の未婚率（国勢調査の実測値）。 */
export function neverMarriedShare(
  dataset: Dataset,
  self: SelfProfile,
): NeverShare {
  const ageCode = censusAgeCodeFor(self.age);
  const cell = ageCode
    ? dataset.census[self.prefecture]?.[self.sex]?.[ageCode]
    : undefined;
  if (!cell || cell.any <= 0) {
    return { available: false, share: null, base: 0, reason: "この区分の国勢調査の値がありません。" };
  }
  return { available: true, share: cell.never / cell.any, base: cell.any, reason: undefined };
}

export interface MeetupInputs {
  meetingsPerMonth: number;
  months: number;
  /** 候補者1人あたりの婚姻成立確率（0〜1）。未設定は null。 */
  probabilityPerCandidate: number | null;
}

export const DEFAULT_MEETUP: MeetupInputs = {
  meetingsPerMonth: 2,
  months: 12,
  probabilityPerCandidate: null,
};

export interface MeetupScenario {
  available: boolean;
  n: number;
  probability: number | null;
  reason?: string;
  warnings: string[];
}

/**
 * 各候補者について独立・一定の成立確率 p、期間内の候補者数 n を仮定し、
 * 1-(1-p)^n を「シナリオ上の成立確率」として計算する。
 * p は公的統計から自動的に決めない（未設定なら算出しない）。
 */
export function computeMeetupScenario(inputs: MeetupInputs): MeetupScenario {
  const warnings = [
    "出会いの重複、交際期間、年齢の変化、相互選択、候補者数の上限を反映しない単純化モデルです。",
    "期間内に結婚できる実測確率ではなく、個人の価値や選ばれやすさを示すものでもありません。",
  ];
  if (inputs.probabilityPerCandidate === null) {
    return {
      available: false,
      n: 0,
      probability: null,
      reason: "候補者1人あたりの成立確率が未設定です。値を入れるとシナリオを計算します。",
      warnings,
    };
  }
  if (!Number.isFinite(inputs.meetingsPerMonth) || inputs.meetingsPerMonth < 0) {
    return { available: false, n: 0, probability: null, reason: "月間の出会い人数は0以上で入力してください。", warnings };
  }
  if (!Number.isFinite(inputs.months) || inputs.months < 0) {
    return { available: false, n: 0, probability: null, reason: "婚活期間は0か月以上で入力してください。", warnings };
  }
  const p = inputs.probabilityPerCandidate;
  if (!Number.isFinite(p) || p < 0 || p > 1) {
    return { available: false, n: 0, probability: null, reason: "成立確率は0〜100%の範囲で入力してください。", warnings };
  }

  const n = Math.floor(Math.max(0, inputs.meetingsPerMonth) * Math.max(0, inputs.months) + 1e-9);
  const probability = n === 0 ? 0 : 1 - Math.pow(1 - p, n);
  return { available: true, n, probability, warnings };
}

export const MARITAL_AS_CONDITION: Record<SelfMarital, Marital> = {
  never: "never",
  widowed: "widowed",
  divorced: "divorced",
};
