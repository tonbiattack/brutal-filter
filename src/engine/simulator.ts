import { ageClasses, prefectureLabel } from "./dataset";
import { computeEstimate, normalSurvival } from "./estimate";
import type { Conditions, Dataset, Marital, Sex } from "./types";

/** 自分の婚姻歴。婚活の対象になるのは配偶者のいない人だけなので、有配偶は選べない。 */
export type SelfMarital = "never" | "widowed" | "divorced";

export const SELF_MARITAL_CHOICES: { value: SelfMarital; label: string }[] = [
  { value: "never", label: "未婚" },
  { value: "widowed", label: "死別" },
  { value: "divorced", label: "離別" },
];

export const MIN_SELF_AGE = 18;
export const MAX_SELF_AGE = 79;

/**
 * 自分の属性。性別と年齢だけが必須で、それ以外は未指定（null）を選べる。
 * 未指定を 0 や平均値で補完しない。年収 0 は「収入なし」の実測値で、未指定とは別物。
 */
export interface SelfProfile {
  sex: Sex;
  age: number;
  /** 居住都道府県。null は未指定（全国の統計を使う）。 */
  prefecture: string | null;
  /** 万円。0 は「収入なし」、null は未指定。 */
  income: number | null;
  height: number | null;
  marital: SelfMarital | null;
  /** 婚活期間（月数）。null は未設定。 */
  months: number | null;
}

export const DEFAULT_SELF: SelfProfile = {
  sex: "male",
  age: 30,
  prefecture: null,
  income: null,
  height: null,
  marital: null,
  months: null,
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

export type PositionKind = "measured" | "assumed" | "unavailable" | "unspecified";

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

const unavailableStat = (reason: string, detail: string): PositionStat => ({
  kind: "unavailable",
  percentile: null,
  headline: "算出不可",
  detail,
  denominator: "—",
  source: "—",
  reason,
});

const unspecifiedStat = (what: string, detail: string): PositionStat => ({
  kind: "unspecified",
  percentile: null,
  headline: "未指定",
  detail,
  denominator: "—",
  source: "—",
  reason: `${what}が未指定のため、この項目の分析は行いません。`,
});

const REGION_NAME: Record<string, string> = {
  "00000": "全国",
};

function regionLabel(code: string | null): string {
  if (code === null) return REGION_NAME["00000"];
  return prefectureLabel(code);
}

/**
 * 同年代・同性・同一都道府県（未指定なら全国）の有業者の所得分布のどこに自分がいるかを返す。
 * 所得階級の中では一様に分布していると仮定して線形に補間する。
 * 分母は所得階級が判明している有業者で、不詳・無業者は含めない。
 */
/**
 * 信頼性モデルの基準率 q。相手の条件（年齢・地域・婚姻歴）のうち、
 * 年収条件も満たす人の割合を、画面に出ている推計と同じ母集団で返す。
 * 身長は q の対象外（年収条件だけの割合）なので除いて計算する。
 */
export function credibilityBaseRate(dataset: Dataset, partner: Conditions): number | null {
  const estimate = computeEstimate(dataset, { ...partner, heightMin: 0, heightMax: 0 });
  const marital = estimate.steps.reduce((sum, step) => sum + step.maritalCount, 0);
  if (!estimate.complete || marital <= 0) return null;
  return estimate.matched / marital;
}

export function incomePosition(dataset: Dataset, self: SelfProfile): PositionStat {
  if (self.income === null) {
    return unspecifiedStat(
      "年収",
      "年収を入力すると、同じ区分の所得分布のどこにいるかを表示します。未入力のあいだは0円として扱いません。",
    );
  }
  const ageCode = censusAgeCodeFor(self.age);
  if (!ageCode) {
    return unavailableStat("年齢が集計区分の範囲外です。", "15〜120歳の範囲で入力してください。");
  }
  const estatCode = estatAgeCodeFor(ageCode);
  const regionCode = self.prefecture ?? "00000";
  const cell = estatCode
    ? dataset.income[regionCode]?.[self.sex]?.[estatCode]?.any
    : undefined;
  if (!cell) {
    return unavailableStat(
      `${regionLabel(self.prefecture)}・この性別・年齢の所得分布が公表されていません。`,
      "所得の位置づけは、所得階級別の有業者数が公表されている範囲でのみ表示できます。",
    );
  }
  if (cell.flags.missing || cell.flags.suppressed) {
    return unavailableStat(
      "この区分の所得階級が秘匿または欠測です。",
      "原表で値が秘匿（X）または欠測のため、分布を復元できません。",
    );
  }
  const known = cell.byClass.reduce((sum, value) => sum + value, 0);
  if (known <= 0) {
    return unavailableStat(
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
    denominator: `${regionLabel(self.prefecture)}・${self.sex === "male" ? "男性" : "女性"}・${self.age}歳（年齢階級は${ageCode.replace("_", "〜").replace("85〜plus", "85歳以上")}）の有業者のうち、所得階級が判明している人`,
    source: "令和4年就業構造基本調査 第23表（5歳階級の年齢区分。25〜29歳などは階級の値をそのまま使う）",
  };
}

/** 同年代・同性の身長分布（平均・標準偏差）から、自分より低い人の割合を返す。 */
export function heightPosition(dataset: Dataset, self: SelfProfile): PositionStat {
  if (self.height === null) {
    return unspecifiedStat(
      "身長",
      "身長を入力すると、同年代・同性の分布のどこにいるかを表示します。",
    );
  }
  const ageCode = censusAgeCodeFor(self.age);
  if (!ageCode) {
    return unavailableStat("年齢が集計区分の範囲外です。", "15〜120歳の範囲で入力してください。");
  }
  const stat = dataset.meta.height[self.sex]?.[ageCode];
  if (!stat || stat.n <= 0 || stat.sd <= 0) {
    return unavailableStat(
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

/**
 * 同年代・同性の未婚率（国勢調査の実測値）。
 * 居住地が未指定のときは全国の値を使い、そのことを reason に残す。
 */
export function neverMarriedShare(
  dataset: Dataset,
  self: SelfProfile,
): NeverShare {
  const ageCode = censusAgeCodeFor(self.age);
  if (!ageCode) {
    return { available: false, share: null, base: 0, reason: "年齢が集計区分の範囲外です。" };
  }
  const regionCode = self.prefecture ?? "00000";
  const cell = dataset.census[regionCode]?.[self.sex]?.[ageCode];
  if (!cell || cell.any <= 0) {
    return {
      available: false,
      share: null,
      base: 0,
      reason: `${regionLabel(self.prefecture)}のこの区分の国勢調査の値がありません。`,
    };
  }
  return { available: true, share: cell.never / cell.any, base: cell.any, reason: undefined };
}

export interface MeetupInputs {
  meetingsPerMonth: number;
  /** 婚活期間（月数）。null は未設定で、期間依存の計算をしない。 */
  months: number | null;
  /** 候補者1人あたりの婚姻成立確率（0〜1）。未設定は null。 */
  probabilityPerCandidate: number | null;
}

export const DEFAULT_MEETUP: MeetupInputs = {
  meetingsPerMonth: 2,
  months: null,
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
  if (inputs.months === null) {
    return {
      available: false,
      n: 0,
      probability: null,
      reason: "婚活期間が未指定です。期間を選ぶと、期間に依存するシナリオを計算します。",
      warnings,
    };
  }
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
