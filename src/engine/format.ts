export function formatCount(value: number): string {
  return Math.round(value).toLocaleString("ja-JP");
}

/** 大きい数字を「約12万3,000人」のように読みやすくする。 */
export function formatApprox(value: number): string {
  const rounded = Math.round(value);
  if (rounded >= 10000) {
    const man = rounded / 10000;
    return `約${man.toLocaleString("ja-JP", { maximumFractionDigits: 1 })}万人`;
  }
  return `約${rounded.toLocaleString("ja-JP")}人`;
}

export function formatPercentage(value: number): string {
  if (value > 0 && value < 0.05) return "0.05%未満";
  return `${value.toFixed(value < 10 ? 2 : 1)}%`;
}

export function formatOneInN(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return "—";
  if (value >= 1000) return `約${Math.round(value).toLocaleString("ja-JP")}人に1人`;
  if (value >= 10) return `約${Math.round(value)}人に1人`;
  return `約${value.toFixed(1)}人に1人`;
}
