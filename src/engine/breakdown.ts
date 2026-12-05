import { heightRangeLabel } from "./dataset";
import type { Estimate } from "./types";

export type BreakdownKey = "base" | "marital" | "income" | "height";

export interface BreakdownRow {
  key: BreakdownKey;
  label: string;
  detail: string;
  method: string;
  tone: "measured" | "applied" | "assumed";
  value: number;
  /** 直前の段階に対する割合（母数なら 100） */
  ratio: number;
  available: boolean;
  reason: string | null;
}

const MARITAL_DETAIL: Record<string, string> = {
  any: "こだわらない",
  never: "未婚",
  married: "有配偶（既婚）",
  widowed: "死別",
  divorced: "離別",
};

const SEX_WORD: Record<string, string> = { male: "男性", female: "女性" };

/**
 * 条件ごとの人数の内訳。画面・共有画像・エクスポートで同じ値を使うため、
 * 表示用の段階（母数 → 婚姻歴 → 年収 → 身長）をここで一度だけ組み立てる。
 */
export function breakdownOf(estimate: Estimate): BreakdownRow[] {
  const { conditions } = estimate;
  const sexWord = SEX_WORD[conditions.sex] ?? "";
  const heightMin = conditions.heightMin ?? 0;
  const heightMax = conditions.heightMax ?? 0;
  const rows: BreakdownRow[] = [
    {
      key: "base",
      label: "母数",
      detail: `${sexWord}・${estimate.ageRangeLabel}・${estimate.prefectureLabel}`,
      method: "実測",
      tone: "measured",
      value: estimate.base,
      ratio: 100,
      available: !estimate.baseUnavailable,
      reason: estimate.baseUnavailableReason,
    },
    {
      key: "marital",
      label: "婚姻歴",
      detail: conditions.maritals.includes("any")
        ? "こだわらない"
        : conditions.maritals.map((marital) => MARITAL_DETAIL[marital] ?? marital).join("・"),
      method: "実測",
      tone: "measured",
      value: estimate.maritalCount,
      ratio: estimate.base > 0 ? (estimate.maritalCount / estimate.base) * 100 : 0,
      available: !estimate.baseUnavailable,
      reason: estimate.baseUnavailableReason,
    },
  ];

  if (estimate.incomeApplied) {
    const value = estimate.steps.reduce(
      (sum, step) => sum + step.maritalCount * step.incomeRate,
      0,
    );
    rows.push({
      key: "income",
      label: "年収",
      detail: estimate.incomeLabel,
      method: "割合を適用",
      tone: "applied",
      value,
      ratio: estimate.maritalCount > 0 ? (value / estimate.maritalCount) * 100 : 0,
      available: !estimate.incomeUnavailable,
      reason: estimate.incomeUnavailableReason,
    });
  }

  if (estimate.heightApplied) {
    const previous = estimate.incomeApplied ? rows[rows.length - 1].value : estimate.maritalCount;
    rows.push({
      key: "height",
      label: "身長",
      detail: heightRangeLabel(heightMin, heightMax),
      method: "仮定（正規分布）",
      tone: "assumed",
      value: estimate.matched,
      ratio: previous > 0 ? (estimate.matched / previous) * 100 : 0,
      available: !estimate.heightUnavailable,
      reason: estimate.heightUnavailableReason,
    });
  }

  return rows;
}
