import historyJson from "../data/history.json";
import type { Conditions, Dataset, Marital } from "./types";

export interface CensusCell {
  total: number;
  unknown: number;
  never: number;
  married: number;
  widowed: number;
  divorced: number;
}

interface HistoryData {
  year: number;
  source: { name: string; url: string; page: string; surveyYear: number; note: string };
  regions: Record<string, Record<"male" | "female", Record<string, CensusCell>>>;
}

const history = historyJson as unknown as HistoryData;

export const PREVIOUS_CENSUS_YEAR = history.year;

export interface CensusSnapshot {
  year: number;
  base: number;
  marital: number;
  incomeApplied: boolean;
  heightApplied: boolean;
}

export type HistoryComparison =
  | {
      status: "ok";
      previous: CensusSnapshot;
      current: CensusSnapshot;
      baseChangePct: number;
      maritalChangePct: number;
    }
  | { status: "unavailable"; reason: string };

type MaritalKey = Exclude<Marital, "any">;

function maritalFields(maritals: Marital[]): MaritalKey[] | "any" {
  if (maritals.includes("any")) return "any";
  return maritals as MaritalKey[];
}

/** 2015年の母数・婚姻歴を、選択中の都道府県・性別・年齢で合計する。 */
function previousSnapshot(conditions: Conditions, dataset: Dataset): { base: number; marital: number } {
  const fields = maritalFields(conditions.maritals);
  let base = 0;
  let marital = 0;
  for (const prefecture of conditions.prefectures) {
    const region = history.regions[prefecture];
    if (!region) continue;
    for (let index = conditions.ageFrom; index <= conditions.ageTo; index += 1) {
      const code = dataset.meta.ageClasses[index]?.code;
      if (!code) continue;
      const cell = region[conditions.sex][code];
      if (!cell) continue;
      // 2020年データの any は「不詳を除く」ため、2015年も不詳を除いて合わせる。
      base += cell.total - cell.unknown;
      if (fields === "any") {
        marital += cell.total - cell.unknown;
      } else {
        for (const field of fields) marital += cell[field];
      }
    }
  }
  return { base, marital };
}

function currentSnapshot(conditions: Conditions, dataset: Dataset): { base: number; marital: number } {
  const fields = maritalFields(conditions.maritals);
  let base = 0;
  let marital = 0;
  for (const prefecture of conditions.prefectures) {
    const region = dataset.census[prefecture];
    if (!region) continue;
    for (let index = conditions.ageFrom; index <= conditions.ageTo; index += 1) {
      const code = dataset.meta.ageClasses[index]?.code;
      if (!code) continue;
      const cell = region[conditions.sex]?.[code];
      if (!cell) continue;
      base += cell.any;
      if (fields === "any") {
        marital += cell.any;
      } else {
        for (const field of fields) marital += cell[field];
      }
    }
  }
  return { base, marital };
}

function changePercent(current: number, previous: number): number {
  if (previous === 0) return 0;
  return ((current - previous) / previous) * 100;
}

/**
 * 2015年国勢調査との比較。
 *
 * 2015年に同じ定義の表があるのは「母数」と「婚姻歴」まで。年収・身長は
 * 2020年以降の調査しか取り込んでいないため、条件に含まれるときは比較しない
 * （古い年収を現在の年収として扱わない）。
 */
export function compareWithPreviousCensus(dataset: Dataset, conditions: Conditions): HistoryComparison {
  const incomeApplied = (conditions.incomeMin ?? 0) > 0 || (conditions.incomeMax ?? 0) > 0;
  const heightApplied = (conditions.heightMin ?? 0) > 0 || (conditions.heightMax ?? 0) > 0;
  if (incomeApplied || heightApplied) {
    return {
      status: "unavailable",
      reason:
        "年収・身長は2015年に同じ定義の表がないため、母数と婚姻歴だけを同じ条件で比べられます。年収・身長の条件を外すと比較できます。",
    };
  }
  if (conditions.prefectures.length === 0) {
    return { status: "unavailable", reason: "地域を選ぶと2015年との比較を表示します。" };
  }

  const previous = previousSnapshot(conditions, dataset);
  const current = currentSnapshot(conditions, dataset);
  if (previous.base <= 0) {
    return { status: "unavailable", reason: "2015年の母数が取得できない条件です。" };
  }

  return {
    status: "ok",
    previous: { year: PREVIOUS_CENSUS_YEAR, ...previous, incomeApplied, heightApplied },
    current: { year: 2020, ...current, incomeApplied, heightApplied },
    baseChangePct: changePercent(current.base, previous.base),
    maritalChangePct: changePercent(current.marital, previous.marital),
  };
}
