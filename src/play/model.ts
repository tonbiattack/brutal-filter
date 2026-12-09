import type { Dataset, Sex } from "../engine/types";
import { incomeSplit, normalSurvival } from "../engine/estimate";
import type { Estimate } from "../engine/types";

/** 出会いの仮定。すべて利用者が動かせる値で、実測ではない。 */
export interface Assumptions {
  /** 1年に新しく知り合う人数 */
  meetPerYear: number;
  /** 知り合った相手と相互に交際に至る割合（0〜1）。連絡継続と交際を含む。 */
  acceptRate: number;
  /** 何年分を試算するか（試算の窓） */
  years: number;
}

export interface MatchModel {
  /** 出会いの母集団のうち、条件に合う人の割合 */
  share: number;
  /** 1回の出会いが成立する確率（条件適合 × 相互選択） */
  p: number;
  /** 1年に成立する確率 */
  pYear: number;
  /** 1・3・5年以内に成立する確率 */
  within: Record<1 | 3 | 5, number>;
  /** 成立までの期待年数（成立しない場合は null） */
  expectedYears: number | null;
  /** 成立までの中央値年数 */
  medianYears: number | null;
  /** 試算の窓の中で成立しない割合 */
  unmatched: number;
  /** 窓（assumptions.years）以内に成立する確率 */
  withinWindow: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * 出会いと交際成立を別の事象として扱う。1回の出会いが成立する確率は
 * 「条件適合割合 × 相互選択割合」。年ごとの出会いは独立な試行とみなす。
 */
export function matchModel(
  estimate: Pick<Estimate, "matched" | "base" | "complete">,
  assumptions: Assumptions,
): MatchModel | null {
  if (!estimate.complete || estimate.base <= 0 || estimate.matched <= 0) return null;

  const share = clamp01(estimate.matched / estimate.base);
  const n = Math.max(1, Math.round(assumptions.meetPerYear));
  const p = clamp01(share * clamp01(assumptions.acceptRate));

  const withinYears = (years: number) => 1 - Math.pow(1 - p, n * years);
  const expectedYears = p > 0 ? 1 / (n * p) : null;
  const medianYears = p <= 0 ? null : p >= 1 ? 1 / n : Math.log(0.5) / Math.log(1 - p) / n;

  return {
    share,
    p,
    pYear: withinYears(1),
    within: { 1: withinYears(1), 3: withinYears(3), 5: withinYears(5) },
    expectedYears,
    medianYears,
    unmatched: 1 - withinYears(assumptions.years),
    withinWindow: withinYears(assumptions.years),
  };
}

/** 再現性のある乱数（mulberry32）。同じシードなら同じ並びを返す。 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Simulation {
  /** 各回の成立までの年数。未成立は null。 */
  years: Array<number | null>;
  /** 窓の中で成立した回数 */
  matched: number;
  trials: number;
}

/**
 * 人生を複数回引く。各回は「知り合う→条件に合う→相互選択」を独立に試し、
 * 成立したらその時点で終了する。窓を超えたら未成立として数える。
 */
export function simulateLives(
  model: Pick<MatchModel, "p">,
  assumptions: Pick<Assumptions, "meetPerYear" | "years">,
  options: { trials: number; seed: number },
): Simulation {
  const random = mulberry32(options.seed);
  const n = Math.max(1, Math.round(assumptions.meetPerYear));
  const horizon = Math.max(1, assumptions.years);
  const maxAttempts = n * horizon;
  const years: Array<number | null> = [];
  let matched = 0;

  for (let trial = 0; trial < options.trials; trial += 1) {
    let attempts = 0;
    let matchedYear: number | null = null;
    while (attempts < maxAttempts) {
      attempts += 1;
      if (random() < model.p) {
        matchedYear = attempts / n;
        matched += 1;
        break;
      }
    }
    years.push(matchedYear);
  }

  return { years, matched, trials: options.trials };
}

export interface LifeTimeline {
  year: number;
  meetings: number;
  hits: number;
}

export interface LifeRun {
  /** 年ごとの出会いと成立の数 */
  timeline: LifeTimeline[];
  /** 成立した年（未成立は null） */
  matchedYear: number | null;
}

/**
 * 1回分の人生を、年ごとの内訳つきで引く。乱数はシードから再現できる。
 * 成立しても窓の終わりまでは記録しない（成立したらその年で止める）。
 */
export function runOneLife(
  model: Pick<MatchModel, "p">,
  assumptions: Pick<Assumptions, "meetPerYear" | "years">,
  seed: number,
): LifeRun {
  const random = mulberry32(seed);
  const n = Math.max(1, Math.round(assumptions.meetPerYear));
  const horizon = Math.max(1, assumptions.years);
  const timeline: LifeTimeline[] = [];
  let matchedYear: number | null = null;

  for (let year = 1; year <= horizon; year += 1) {
    let hits = 0;
    for (let meeting = 0; meeting < n; meeting += 1) {
      if (random() < model.p) {
        hits += 1;
        if (matchedYear === null) matchedYear = year - 1 + (meeting + 1) / n;
      }
    }
    timeline.push({ year, meetings: n, hits });
    if (matchedYear !== null) break;
  }

  return { timeline, matchedYear };
}

/** ヒストグラム用のビン。最後のビンは「窓内で未成立」。 */
export interface HistogramBin {
  label: string;
  from: number;
  count: number;
}

export function histogram(
  simulation: Pick<Simulation, "years">,
  horizon: number,
): HistogramBin[] {
  const bins: HistogramBin[] = [];
  for (let year = 1; year <= horizon; year += 1) {
    bins.push({ label: `${year}年目`, from: year - 1, count: 0 });
  }
  const unmatched = { label: "未成立", from: horizon, count: 0 };

  for (const value of simulation.years) {
    if (value === null || value > horizon) {
      unmatched.count += 1;
      continue;
    }
    const index = Math.min(horizon - 1, Math.max(0, Math.ceil(value) - 1));
    bins[index].count += 1;
  }

  return [...bins, unmatched];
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
  if (percent < 0.05) return "<0.1%";
  if (percent < 1) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}

/** 上位38% のような表記。 */
export function formatPercentile(value: number | null): string {
  if (value === null) return "—";
  const percent = value * 100;
  if (percent < 0.05) return "上位0.1%未満";
  if (percent < 1) return `上位${percent.toFixed(1)}%`;
  return `上位${Math.round(percent)}%`;
}

/** 3.4年 のような年数表記。1年未満は月で出す。 */
export function formatYears(value: number | null): string {
  if (value === null) return "—";
  if (value < 1) return `${Math.round(value * 12)}か月`;
  if (value < 10) {
    const rounded = Math.round(value * 10) / 10;
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}年`;
  }
  return `${Math.round(value)}年`;
}


