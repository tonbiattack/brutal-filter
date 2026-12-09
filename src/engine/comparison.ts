import type { Conditions } from "./types";

/** 基準条件と比べて変わった項目のラベル。比較表で「何を動かしたか」を示す。 */
export function changedConditionLabels(base: Conditions, other: Conditions): string[] {
  const labels: string[] = [];
  if (base.sex !== other.sex) labels.push("性別");
  if (base.ageFrom !== other.ageFrom || base.ageTo !== other.ageTo) labels.push("年齢");
  if (!sameSet(base.prefectures, other.prefectures)) labels.push("都道府県");
  if (!sameSet(base.maritals, other.maritals)) labels.push("婚姻歴");
  if (base.incomeMin !== other.incomeMin || base.incomeMax !== other.incomeMax) {
    labels.push("年収");
  }
  if ((base.heightMin ?? 0) !== (other.heightMin ?? 0) || (base.heightMax ?? 0) !== (other.heightMax ?? 0)) {
    labels.push("身長");
  }
  return labels;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}

export interface ComparisonDelta {
  /** 基準条件との人数差。どちらかが算出不可なら null。 */
  delta: number | null;
  /** 基準条件に対する倍率（基準は 1）。どちらかが 0 なら null。 */
  ratio: number | null;
}

export function comparisonDelta(matched: number | null, baseline: number | null): ComparisonDelta {
  if (matched === null || baseline === null) return { delta: null, ratio: null };
  return {
    delta: matched - baseline,
    ratio: baseline > 0 ? matched / baseline : null,
  };
}

export function formatRatio(ratio: number | null): string {
  if (ratio === null) return "—";
  if (ratio >= 1) return `${ratio.toFixed(ratio >= 10 ? 0 : 2).replace(/\.?0+$/, "")}倍`;
  if (ratio >= 0.1) return `${ratio.toFixed(2)}倍`;
  return `${ratio.toFixed(3)}倍`;
}

