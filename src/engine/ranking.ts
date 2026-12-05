import { NATIONAL_CODE, prefectures } from "./dataset";
import { computeEstimate } from "./estimate";
import type { Conditions, Dataset, Estimate } from "./types";

export interface PrefRow {
  code: string;
  label: string;
  estimate: Estimate;
}

export type RankMetric = "count" | "pct";

/** 47都道府県を、地域以外の条件を固定して個別に集計する。 */
export function prefectureRows(dataset: Dataset, conditions: Conditions): PrefRow[] {
  return prefectures
    .filter((prefecture) => prefecture.code !== NATIONAL_CODE)
    .map((prefecture) => ({
      code: prefecture.code,
      label: prefecture.label,
      estimate: computeEstimate(dataset, { ...conditions, prefectures: [prefecture.code] }),
    }));
}

/**
 * 人数順・割合順に並べる。算出不可の地域は常に末尾へ置き、
 * 「0人」と「算出できない」が順位で混ざらないようにする。
 */
export function sortPrefectureRows(rows: PrefRow[], metric: RankMetric): PrefRow[] {
  return [...rows].sort((a, b) => {
    const aOk = a.estimate.complete;
    const bOk = b.estimate.complete;
    if (aOk !== bOk) return aOk ? -1 : 1;
    if (!aOk) return a.label.localeCompare(b.label, "ja");
    const diff =
      metric === "count"
        ? b.estimate.matched - a.estimate.matched
        : b.estimate.percentage - a.estimate.percentage;
    if (Math.abs(diff) > 1e-9) return diff;
    return a.label.localeCompare(b.label, "ja");
  });
}

/** 47都道府県の合計が全国推計とどれだけずれるかを確かめるための値。 */
export function totalMatched(rows: PrefRow[]): number {
  return rows.reduce((sum, row) => sum + (row.estimate.complete ? row.estimate.matched : 0), 0);
}

export function countUnavailable(rows: PrefRow[]): number {
  return rows.filter((row) => !row.estimate.complete).length;
}
