import { INCOME_OPTIONS, incomeOptionLabel } from "../engine/dataset";
import { sensitivityByAge, sensitivityByIncome } from "../engine/estimate";
import {
  formatCount,
  formatJapaneseCount,
  formatOneInN,
  formatPercentage,
} from "../engine/format";
import type { Dataset, Estimate, Marital } from "../engine/types";

interface Props {
  dataset: Dataset;
  estimate: Estimate;
  onCopyUrl: () => void;
  onDownloadPoster: () => void;
  copied: boolean;
}

const MARITAL_WORD: Record<Marital, string> = {
  any: "",
  never: "未婚",
  married: "既婚",
  widowed: "死別",
  divorced: "離別",
};

const MARITAL_DETAIL: Record<Marital, string> = {
  any: "こだわらない",
  never: "未婚",
  married: "有配偶（既婚）",
  widowed: "死別",
  divorced: "離別",
};

function shareLabel(pct: number): string {
  if (pct <= 0) return "0%";
  if (pct >= 99.95) return "100%";
  return formatPercentage(pct);
}

export function ResultCard({ dataset, estimate, onCopyUrl, onDownloadPoster, copied }: Props) {
  const { conditions } = estimate;
  const sexWord = conditions.sex === "male" ? "男性" : "女性";
  const maritalWord = MARITAL_WORD[conditions.marital];
  const subject =
    `${estimate.prefectureLabel}の${estimate.ageRangeLabel}` +
    (maritalWord ? `・${maritalWord}` : "") +
    `の${sexWord}`;
  const incomePhrase =
    conditions.incomeMin > 0 ? `年収${incomeOptionLabel(conditions.incomeMin)}に` : "";

  if (estimate.unavailableReason) {
    return (
      <section className="result" aria-live="polite">
        <p className="statement statement-quiet">この条件では推計できません。</p>
        <p className="note">{estimate.unavailableReason}</p>
      </section>
    );
  }

  const rows = [
    {
      key: "base",
      label: "母数",
      detail: `${sexWord}・${estimate.ageRangeLabel}・${estimate.prefectureLabel}`,
      method: "実測",
      value: estimate.base,
      ratio: 100,
      tone: "measured" as const,
    },
    {
      key: "marital",
      label: "婚姻歴",
      detail: MARITAL_DETAIL[conditions.marital],
      method: "実測",
      value: estimate.maritalCount,
      ratio: estimate.base > 0 ? (estimate.maritalCount / estimate.base) * 100 : 0,
      tone: "measured" as const,
    },
    ...(estimate.incomeApplied
      ? [
          {
            key: "income",
            label: "年収",
            detail: incomeOptionLabel(conditions.incomeMin),
            method: "割合を適用",
            value: estimate.matched,
            ratio: estimate.percentage,
            tone: "applied" as const,
          },
        ]
      : []),
  ];

  const incomeSensitivity = sensitivityByIncome(dataset, conditions, INCOME_OPTIONS);
  const ageSensitivity = sensitivityByAge(dataset, conditions);
  const showCorrected = estimate.matchedCorrected - estimate.matched > Math.max(1, estimate.matched * 0.005);
  const showTheoreticalMax =
    estimate.matchedTheoreticalMax - estimate.matchedCorrected > Math.max(1, estimate.matchedCorrected * 0.005);

  return (
    <section className="result" aria-live="polite" aria-atomic="true">
      <p
        className="statement"
        key={`${estimate.matched}-${estimate.base}-${estimate.percentage}`}
      >
        {subject}で、{incomePhrase && <span className="nowrap">{incomePhrase}</span>}
        当てはまる人は{" "}
        <span className="nowrap">
          <span className="figure">
            {formatJapaneseCount(estimate.matched)}
            <span className="figure-unit">人</span>
          </span>
          。
        </span>
      </p>

      <dl className="stats">
        <div className="stat">
          <dt>母数</dt>
          <dd>
            {formatJapaneseCount(estimate.base)}
            <span className="unit">人</span>
          </dd>
        </div>
        <div className="stat">
          <dt>母数に占める割合</dt>
          <dd>{formatPercentage(estimate.percentage)}</dd>
        </div>
        <div className="stat">
          <dt>人数の目安</dt>
          <dd>{formatOneInN(estimate.oneInN)}</dd>
        </div>
      </dl>

      <div className="unit-chart-block">
        <div
          className="unit-chart"
          role="img"
          aria-label={`100人あたり約${Math.max(1, Math.round(estimate.percentage))}人`}
        >
          {Array.from({ length: 100 }, (_, index) => (
            <span
              key={index}
              className={index < Math.min(100, Math.max(1, Math.round(estimate.percentage))) ? "is-on" : ""}
            />
          ))}
        </div>
        <p className="unit-caption">
          100人中 約{Math.min(100, Math.max(1, Math.round(estimate.percentage)))}人
          <span>1マス＝1人</span>
        </p>
      </div>

      {(showCorrected || showTheoreticalMax) && (
        <div className="note">
          {showCorrected && (
            <p>
              所得「不詳」を既知と同じ割合とみなす補正推計では{" "}
              {formatJapaneseCount(estimate.matchedCorrected)}人（
              {formatPercentage(estimate.percentageCorrected)}）。
            </p>
          )}
          {showTheoreticalMax && (
            <p>
              不詳者全員が条件を満たすとした理論上限は{" "}
              {formatJapaneseCount(estimate.matchedTheoreticalMax)}人（
              {formatPercentage(estimate.percentageTheoreticalMax)}）。
            </p>
          )}
          <p className="note-caveat">いずれも信頼区間ではありません。</p>
        </div>
      )}

      <div className="actions">
        <button type="button" className="button primary" onClick={onDownloadPoster}>
          画像を保存
        </button>
        <button type="button" className="button" onClick={onCopyUrl}>
          {copied ? "コピーしました" : "URLをコピー"}
        </button>
      </div>

      <div className="breakdown">
        <h2 className="breakdown-heading">条件ごとの人数</h2>
        {rows.map((row) => (
          <div className={`breakdown-row tone-${row.tone}`} key={row.key}>
            <div className="breakdown-term">
              <span className="breakdown-label">{row.label}</span>
              <span className="breakdown-detail">{row.detail}</span>
              <span className="breakdown-method">{row.method}</span>
            </div>
            <div className="breakdown-meter">
              <span
                className="breakdown-fill"
                style={{ width: `${Math.max(Math.min(row.ratio, 100), row.value > 0 ? 0.6 : 0)}%` }}
              />
            </div>
            <div className="breakdown-value">
              {formatCount(row.value)}
              <span className="unit">人</span>
            </div>
            <div className="breakdown-share">{shareLabel(row.ratio)}</div>
          </div>
        ))}
      </div>

      <details className="details">
        <summary>
          感度分析<span className="summary-hint">条件を動かすと人数はどう変わるか</span>
        </summary>

        <h3>年収の下限を変える</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">年収の下限</th>
              <th scope="col">当てはまる人数</th>
              <th scope="col">母数に対する割合</th>
            </tr>
          </thead>
          <tbody>
            {incomeSensitivity.map((row) => (
              <tr key={row.min} className={row.min === conditions.incomeMin ? "is-current" : ""}>
                <th scope="row">{incomeOptionLabel(row.min)}</th>
                <td>{formatJapaneseCount(row.matched)}人</td>
                <td>{formatPercentage(row.percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>年齢範囲を広げる・狭める</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">年齢</th>
              <th scope="col">当てはまる人数</th>
              <th scope="col">その範囲の母数に対する割合</th>
            </tr>
          </thead>
          <tbody>
            {ageSensitivity.map((row) => (
              <tr key={row.key} className={row.key === "base" ? "is-current" : ""}>
                <th scope="row">{row.label}</th>
                <td>{formatJapaneseCount(row.matched)}人</td>
                <td>{formatPercentage(row.percentage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">
          「広げる」は上下に5歳階級を1つずつ追加、「狭める」は上下から1つずつ外した場合です。
        </p>

        {estimate.steps.length > 1 && (
          <>
            <h3>年齢階級別の内訳</h3>
            <table className="data-table">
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
