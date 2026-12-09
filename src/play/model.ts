import type { Dataset, Sex } from "../engine/types";
import { incomeSplit, normalSurvival } from "../engine/estimate";
import type { Estimate } from "../engine/types";

/** 出会いの仮定。すべて利用者が動かせる値で、実測ではない。 */
export interface Assumptions {
  /** 1年に新しく知り合う人数 */
  meetPerYear: number;
  /** 知り合った人のうち、連絡が続く割合（0〜1） */
  contactRate: number;
  /** 連絡が続いた人のうち、交際に至る割合（0〜1） */
  dateRate: number;
  /** 何年分を試算するか */
  years: number;
}

export interface PlayResult {
  /** 出会いの母集団のうち、条件に合う人の割合 */
  share: number;
  /** 1年あたりの期待人数 */
  lambda: number;
  /** 期間内に条件に合う相手と出会える確率（1-exp(-λT)） */
  probability: number;
  /** 仮定を弱めたときの確率 */
  low: number;
  /** 仮定を強めたときの確率 */
  high: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * 出会える確率の試算。条件に合う人の割合は推計から取り、接触率と交際率は
 * 利用者の仮定をそのまま掛ける。Poisson 過程（出会いは独立に起きる）を仮定する。
 */
export function playProbability(
  estimate: Pick<Estimate, "matched" | "base" | "complete">,
  assumptions: Assumptions,
): PlayResult | null {
  if (!estimate.complete || estimate.base <= 0 || estimate.matched <= 0) return null;

  const share = clamp01(estimate.matched / estimate.base);
  const contact = clamp01(assumptions.contactRate);
  const date = clamp01(assumptions.dateRate);
  const years = Math.max(0, assumptions.years);

  const rate = (meet: number, scale: number) =>
    Math.max(0, meet * scale) * contact * date * share;

  const lambda = rate(assumptions.meetPerYear, 1);
  const probability = 1 - Math.exp(-lambda * years);

  return {
    share,
    lambda,
    probability,
    low: 1 - Math.exp(-rate(assumptions.meetPerYear, 0.5) * years),
    high: 1 - Math.exp(-rate(assumptions.meetPerYear, 1.5) * years),
  };
}

export interface SpecPosition {
  /** 同性・同年代の中で、年収が自分以上の人に当てはまる割合 */
  incomeShare: number | null;
  /** 同性・同年代の中で、身長が自分以上の人に当てはまる割合 */
  heightShare: number | null;
  /** 両方を満たす割合（年収と身長は独立と仮定） */
  bothShare: number | null;
}

/**
 * 自分のスペックが同年代の同性の中でどのあたりかを、公表統計から出す。
 * 年収は所得階級の分布、身長は平均・標準偏差の正規近似。どちらも「モテ」の実測ではない。
 */
export function specPosition(
  dataset: Dataset,
  sex: Sex,
  ageCode: string,
  incomeMin: number,
  height: number,
): SpecPosition {
  const income =
    incomeMin > 0 ? incomeSplit(dataset, "00000", sex, ageCode, "any", incomeMin, 0) : null;
  const stat = dataset.meta.height[sex][ageCode];

  const incomeShare = income?.available ? clamp01(income.rate) : null;
  const heightShare = stat ? clamp01(normalSurvival(height, stat.mean, stat.sd)) : null;
  const bothShare =
    incomeShare !== null && heightShare !== null ? incomeShare * heightShare : null;

  return { incomeShare, heightShare, bothShare };
}

/** 0.4% のような小さい値も潰さず、%表記にする。 */
export function formatProbability(value: number): string {
  const percent = value * 100;
  if (percent < 0.05) return "<0.1%"; if (percent < 1) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}

/** 上位38% のような表記。 */
export function formatPercentile(value: number | null): string {
  if (value === null) return "—";
  const percent = value * 100;
  if (percent < 0.05) return "上位0.1%未満"; if (percent < 1) return `上位${percent.toFixed(1)}%`;
  return `上位${Math.round(percent)}%`;
}


