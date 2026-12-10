import type { Conditions } from "./types";

/** 現在のデータセットが使っている統計と調査年。 */
export const SURVEY_YEARS = {
  census: 2020,
  income: 2022,
  height: 2024,
} as const;

/** 時系列で比べられる範囲。 */
export type TimeSeriesScope = "none" | "census-base-and-marital";

export interface TimeSeriesAvailability {
  supported: boolean;
  scope: TimeSeriesScope;
  reason: string;
}

export const PREVIOUS_CENSUS_REASON =
  "2015年国勢調査の母数と婚姻歴の範囲でのみ比較できます。年収・身長は2015年に同じ定義の表がないため比較しません。";

/**
 * 時系列比較の可否。
 *
 * 本編の推計は、国勢調査（2020年）・就業構造基本調査（2022年）・
 * 国民健康・栄養調査（2024年）という調査年の異なる統計を掛け合わせている。
 * このうち2015年国勢調査の第5-2表だけは、年齢階級（15区分）と配偶関係の区分が
 * 2020年データと同じため、母数と婚姻歴に限って比較できる。
 * 年収・身長は定義の揃う過去表がないので比較しない。
 */
export function timeSeriesAvailability(_conditions?: Conditions): TimeSeriesAvailability {
  return {
    supported: true,
    scope: "census-base-and-marital",
    reason: PREVIOUS_CENSUS_REASON,
  };
}
