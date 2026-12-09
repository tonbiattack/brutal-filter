import { heightRangeLabel, incomeRangeLabel } from "./dataset";
import { formatJapaneseCount, formatPercentage } from "./format";
import type { Estimate, Marital } from "./types";

const MARITAL_WORD: Record<Marital, string> = {
  any: "",
  never: "未婚",
  married: "既婚",
  widowed: "死別",
  divorced: "離別",
};

const SEX_WORD = { male: "男性", female: "女性" } as const;

/** 画面の一文と共有文で同じ主語を使う。 */
export function estimateSubject(estimate: Estimate): string {
  const { conditions } = estimate;
  const marital = conditions.maritals.includes("any")
    ? ""
    : conditions.maritals.map((marital) => MARITAL_WORD[marital]).join("・");
  return (
    `${estimate.prefectureLabel}の${estimate.ageRangeLabel}` +
    (marital ? `・${marital}` : "") +
    `の${SEX_WORD[conditions.sex]}`
  );
}

/** 「年収500万円以上、身長170cm以上」のような条件部分。なければ空文字。 */
export function estimateConditionText(estimate: Estimate): string {
  const { conditions } = estimate;
  const parts: string[] = [];
  if (conditions.incomeMin > 0 || conditions.incomeMax > 0) {
    parts.push(`年収${incomeRangeLabel(conditions.incomeMin, conditions.incomeMax)}`);
  }
  if (estimate.heightApplied) {
    parts.push(`身長${heightRangeLabel(conditions.heightMin ?? 0, conditions.heightMax ?? 0)}`);
  }
  return parts.join("、");
}

/**
 * SNS やチャットに貼れる一文。画面の見出しと同じ丸め・割合を使う。
 * 算出できない条件では null（誤った数字を配らない）。
 */
export function shareSentence(estimate: Estimate): string | null {
  if (!estimate.complete || estimate.base <= 0) return null;
  const rounded =
    estimate.incomeApplied || estimate.heightApplied
      ? Math.round(estimate.matched / 100) * 100
      : estimate.matched;
  const percentage = (rounded / estimate.base) * 100;
  const condition = estimateConditionText(estimate);
  const head = condition ? `${estimateSubject(estimate)}で、${condition}に当てはまる人は` : `${estimateSubject(estimate)}は`;
  const baseLabel =
    (estimate.prefectureLabel === "全国" ? "" : `${estimate.prefectureLabel}の`) +
    `${estimate.ageRangeLabel}の${SEX_WORD[estimate.conditions.sex]}`;
  return `${head} ${formatJapaneseCount(rounded)}人（${baseLabel}の${formatPercentage(percentage)}）。`;
}
