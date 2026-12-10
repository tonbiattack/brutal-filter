import type { Conditions } from "./types";

/** 現在のデータセットが使っている統計と調査年。 */
export const SURVEY_YEARS = {
  census: 2020,
  income: 2022,
  height: 2024,
} as const;

export interface TimeSeriesAvailability {
  supported: boolean;
  reason: string;
}

/**
 * 時系列比較の可否。
 *
 * 本編の推計は、国勢調査（2020年）・就業構造基本調査（2022年）・
 * 国民健康・栄養調査（2024年）という調査年の異なる統計を掛け合わせている。
 * 過去の同じ条件を再現するには、それぞれの調査年について同じ定義・年齢階級の表が必要で、
 * いまは 1 年分しか取り込んでいない。そのため、条件によらず時系列比較は「算出不可」とする。
 * 古い推計を現在の実測値として扱わないための明示的なガード。
 */
export function timeSeriesAvailability(_conditions?: Conditions): TimeSeriesAvailability {
  return {
    supported: false,
    reason:
      "調査年が異なる統計を組み合わせているため、過去調査との時系列比較は行っていません。比較可能な過去調査の表を取り込むまで、古い推計を現在の値として表示しません。",
  };
}
