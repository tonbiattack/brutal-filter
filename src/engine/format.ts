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

/** 日本語の万・億区切りで「5万9,361」のように表す。 */
export function formatJapaneseCount(value: number): string {  const n = Math.round(Math.abs(value));
  const sign = value < 0 ? "-" : "";
  if (n < 10000) return sign + n.toLocaleString("ja-JP");

  const oku = Math.floor(n / 100_000_000);
  const man = Math.floor((n % 100_000_000) / 10000);
  const rest = n % 10000;

  let text = "";
  if (oku > 0) text += `${oku.toLocaleString("ja-JP")}億`;
  if (man > 0) text += `${man.toLocaleString("ja-JP")}万`;
  if (rest > 0) text += rest.toLocaleString("ja-JP");
  return sign + text;
}

/**
 * 推計値の表示用。原表が100人単位に丸められているため、
 * 推計値も100人単位に丸めて過剰な精度を見せない。
 */
export function formatEstimatedCount(value: number): string {
  if (value <= 0) return formatJapaneseCount(0);
  return formatJapaneseCount(Math.round(value / 100) * 100);
}

export function formatPercentage(value: number): string {  if (value > 0 && value < 0.05) return "0.05%未満";
  return `${value.toFixed(value < 10 ? 2 : 1)}%`;
}

export function formatOneInN(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return "—";
  // ほぼ全員に当てはまる場合、「約1.0人に1人」は意味をなさない。
  if (value <= 1.02) return "ほぼ全員";
  if (value >= 1000) return `約${Math.round(value).toLocaleString("ja-JP")}人に1人`;
  if (value >= 10) return `約${Math.round(value)}人に1人`;
  return `約${value.toFixed(1)}人に1人`;
}
