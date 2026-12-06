import type { Estimate } from "../engine/types";
import { formatCount, formatPercentage } from "../engine/format";

export function LiveBar({ estimate }: { estimate: Estimate }) {
  if (estimate.unavailableReason) return null;
  const estimated = estimate.incomeApplied || estimate.heightApplied;
  const count = estimated ? Math.round(estimate.matched / 100) * 100 : estimate.matched;

  return (
    <div className="live-bar" aria-live="polite">
      <span className="live-label">いまの推計</span>
      <strong className="live-value">{formatCount(count)}人</strong>
      <span className="live-share">母数の {formatPercentage(estimate.percentage)}</span>
      <a className="live-link" href="#result">
        内訳
      </a>
    </div>
  );
}
