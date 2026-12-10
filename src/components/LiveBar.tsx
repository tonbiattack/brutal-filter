import type { Estimate } from "../engine/types";
import { useI18n } from "../i18n";

export function LiveBar({ estimate }: { estimate: Estimate }) {
  const { lang, tr, fmtCount } = useI18n();
  if (estimate.unavailableReason) return null;
  const estimated = estimate.incomeApplied || estimate.heightApplied;
  const count = estimated ? Math.round(estimate.matched / 100) * 100 : estimate.matched;

  return (
    <div className="live-bar" aria-live="polite">
      <span className="live-label">{lang === "en" ? "Current estimate" : "いまの推計"}</span>
      <strong className="live-value">{fmtCount(count)}</strong>
      <span className="live-share">
        {lang === "en"
          ? `${estimate.percentage.toFixed(2)}% of base`
          : `母数の ${estimate.percentage.toFixed(2)}%`}
      </span>
      <a className="live-link" href="#result">
        {tr("内訳")}
      </a>
    </div>
  );
}
