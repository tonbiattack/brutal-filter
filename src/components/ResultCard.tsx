import { INCOME_OPTIONS, incomeOptionLabel } from "../engine/dataset";
import { sensitivityByAge, sensitivityByIncome } from "../engine/estimate";
import { formatApprox, formatCount, formatOneInN, formatPercentage } from "../engine/format";
import type { Dataset, Estimate } from "../engine/types";

interface Props {
  dataset: Dataset;
  estimate: Estimate;
  onCopyUrl: () => void;
  onDownloadPoster: () => void;
  copied: boolean;
}

export function ResultCard({ dataset, estimate, onCopyUrl, onDownloadPoster, copied }: Props) {
  const funnel = [
    {
      key: "base",
      label: "母数",
      detail: `${estimate.conditions.sex === "male" ? "男性" : "女性"}・${estimate.ageRangeLabel}・${estimate.prefectureLabel}`,
      value: estimate.base,
      method: "実測",
      tone: "measured" as const,
    },
    {
      key: "marital",
      label: "婚姻歴",
      detail:
        estimate.conditions.marital === "any"
          ? "こだわらない"
          : estimate.conditions.marital === "never"
            ? "未婚"
            : estimate.conditions.marital === "married"
              ? "有配偶（既婚）"
              : estimate.conditions.marital === "widowed"
                ? "死別"
                : "離別",
      value: estimate.maritalCount,
      method: "実測",
      tone: "measured" as const,
    },
    {
      key: "income",
      label: "年収",
      detail: estimate.incomeLabel,
      value: estimate.matched,
      method: "割合を適用",
      tone: "sharing" as const,
    },
  ];

  const incomeSensitivity = sensitivityByIncome(dataset, estimate.conditions, INCOME_OPTIONS);
  const ageSensitivity = sensitivityByAge(dataset, estimate.conditions, [-1, 0, 1]);

  if (estimate.unavailableReason) {
    return (
      <section className="panel result" aria-live="polite">
        <p className="unavailable">{estimate.unavailableReason}</p>
      </section>
    );
  }

  return (
    <section className="panel result" aria-live="polite">
      <div className="result-head">
        <p className="result-eyebrow">
          {estimate.conditions.sex === "male" ? "男性" : "女性"}・{estimate.ageRangeLabel}・
          {estimate.prefectureLabel}・{estimate.incomeLabel}
        </p>
        <p className="result-number">{formatApprox(estimate.matched)}</p>
        <p className="result-sub">
          母数 {formatCount(estimate.base)} 人のうち <strong>{formatPercentage(estimate.percentage)}</strong>
          <span className="dot" aria-hidden="true">
            ·
          </span>
          {formatOneInN(estimate.oneInN)}
        </p>
        {estimate.matchedUpper > estimate.matched * 1.02 && (
          <p className="result-range">
            所得不詳を按分した上限では {formatApprox(estimate.matchedUpper)}（
            {formatPercentage(estimate.percentageUpper)}）
          </p>
        )}
        <div className="result-actions">
          <button type="button" className="button" onClick={onCopyUrl}>
            {copied ? "URLをコピーしました" : "この条件のURLをコピー"}
          </button>
          <button type="button" className="button ghost" onClick={onDownloadPoster}>
            画像で保存
          </button>
        </div>
      </div>

      <div className="funnel" aria-label="条件ごとの絞り込み">
        {funnel.map((row) => {
          const ratio = estimate.base > 0 ? Math.min(1, row.value / estimate.base) : 0;
          return (
            <div className="funnel-row" key={row.key}>
              <div className="funnel-meta">
                <span className={`tag tag-${row.tone}`}>{row.method}</span>
                <span className="funnel-label">{row.label}</span>
                <span className="funnel-detail">{row.detail}</span>
              </div>
              <div className="funnel-bar">
                <div
                  className={`funnel-fill fill-${row.key}`}
                  style={{ width: `${Math.max(ratio * 100, row.value > 0 ? 1 : 0)}%` }}
                />
              </div>
              <div className="funnel-value">
                <strong>{formatCount(row.value)}</strong> 人
                <span className="funnel-ratio">{formatPercentage(ratio * 100)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <details className="details">
        <summary>感度分析（条件を変えるとどうなるか）</summary>

        <h3>年収の下限を変える</h3>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">年収の下限</th>
              <th scope="col">当てはまる人数</th>
              <th scope="col">母数に対する割合</th>
            </tr>
          </thead>
          <tbody>
            {incomeSensitivity.map((row) => (
              <tr key={row.min} className={row.min === estimate.conditions.incomeMin ? "is-current" : ""}>
                <th scope="row">{incomeOptionLabel(row.min)}</th>
                <td>{formatApprox(row.matched)}人</td>
                <td>{formatPercentage(row.percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>年齢範囲を広げる・狭める</h3>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">年齢</th>
              <th scope="col">当てはまる人数</th>
              <th scope="col">その範囲の母数に対する割合</th>
            </tr>
          </thead>
          <tbody>
            {ageSensitivity.map((row) => (
              <tr key={row.delta} className={row.delta === 0 ? "is-current" : ""}>
                <th scope="row">{row.label}</th>
                <td>{formatApprox(row.matched)}人</td>
                <td>{formatPercentage(row.percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="table-note">
          「1段階広げる」は上下に5歳階級を1つずつ追加、「狭める」は上下から1つずつ外した場合です。
        </p>

        {estimate.steps.length > 1 && (
          <>
            <h3>年齢階級別の内訳</h3>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">年齢</th>
                  <th scope="col">母数</th>
                  <th scope="col">婚姻歴の条件後</th>
                  <th scope="col">年収の条件後</th>
                </tr>
              </thead>
              <tbody>
                {estimate.steps.map((step) => (
                  <tr key={step.ageCode}>
                    <th scope="row">{step.ageLabel}</th>
                    <td>{formatCount(step.base)}</td>
                    <td>{formatCount(step.maritalCount)}</td>
                    <td>{formatCount(step.matched)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </details>
    </section>
  );
}
