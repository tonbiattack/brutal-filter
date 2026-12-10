import { useMemo, useState } from "react";
import {
  heightRangeLabel,
  incomeRangeLabel,
  INCOME_OPTIONS,
} from "../engine/dataset";
import { frechetBounds } from "../engine/bounds";
import { SURVEY_YEARS, timeSeriesAvailability } from "../engine/comparability";
import { impactOfConditions } from "../engine/impact";
import { sensitivityByAge, sensitivityByIncome } from "../engine/estimate";
import {
  formatCount,
  formatEstimatedCount,
  formatJapaneseCount,
  formatOneInN,
  formatPercentage,
} from "../engine/format";
import { estimateConditionText, estimateSubject, shareSentence } from "../engine/summary";
import type { Dataset, Estimate, Marital } from "../engine/types";

interface Props {
  dataset: Dataset;
  estimate: Estimate;
  shareUrl: string;
  onCopyUrl: () => void;
  onDownloadPoster: () => void;
  copied: boolean;
  /** 主ボタンの文言。婚活シミュレーターでは「比較に追加」として使う。 */
  primaryLabel?: string;
}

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

/** 算出不可のセル。0人と誤読されないよう、数字ではなく理由を出す。 */
function Unavailable({ reason }: { reason: string | null }) {
  return (
    <span className="unavailable" title={reason ?? undefined}>
      算出不可
    </span>
  );
}

export function ResultCard({
  dataset,
  estimate,
  shareUrl,
  onCopyUrl,
  onDownloadPoster,
  copied,
  primaryLabel = "画像を保存",
}: Props) {
  const [sentenceCopied, setSentenceCopied] = useState(false);
  const { conditions } = estimate;
  const sexWord = conditions.sex === "male" ? "男性" : "女性";
  const subject = estimateSubject(estimate);
  const conditionText = estimateConditionText(estimate);
  const conditionParts = conditionText ? conditionText.split("、") : [];
  const sentence = shareSentence(estimate);
  const baseIncomplete = estimate.baseUnavailable;
  const incomeIncomplete = estimate.incomeUnavailable;
  const heightIncomplete = estimate.heightUnavailable;
  const incomplete = baseIncomplete || incomeIncomplete || heightIncomplete;
  /** 所得割合を掛けた推計値は100人単位に丸める（原表の丸めに合わせる）。 */
  const rounded = (value: number) =>
    estimate.incomeApplied || estimate.heightApplied ? Math.round(value / 100) * 100 : value;
  const estimated = (value: number) => formatJapaneseCount(rounded(value));
  // 表示した人数から割合と「何人に1人」を出し、画面内の数字どうしを一致させる。
  const displayedMatched = rounded(estimate.matched);
  const displayedPercentage = estimate.base > 0 ? (displayedMatched / estimate.base) * 100 : 0;
  const displayedOneInN = displayedMatched > 0 ? estimate.base / displayedMatched : null;
  const dots = Math.round(displayedPercentage * 10);
  const bounds = useMemo(() => frechetBounds(dataset, conditions), [dataset, conditions]);
  const boundsRounded = {
    lower: Math.round(bounds.lower / 100) * 100,
    upper: Math.round(bounds.upper / 100) * 100,
  };
  const showBounds = bounds.available && bounds.upper > bounds.lower;

  const copySentence = () => {
    if (!sentence) return;
    const done = () => {
      setSentenceCopied(true);
      window.setTimeout(() => setSentenceCopied(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(sentence).then(done, () => {
        window.prompt("この一文をコピーしてください", sentence);
      });
    } else {
      window.prompt("この一文をコピーしてください", sentence);
    }
  };

  const shareOnX = () => {
    if (!sentence) return;
    const text = `${sentence}\n#BrutalFilter`;
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  if (estimate.unavailableReason) {
    return (
      <section className="result" id="result" aria-live="polite">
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
      available: true,
    },
    {
      key: "marital",
      label: "婚姻歴",
      detail: conditions.maritals.includes("any")
        ? "こだわらない"
        : conditions.maritals.map((marital) => MARITAL_DETAIL[marital]).join("・"),
      method: "実測",
      value: estimate.maritalCount,
      ratio: estimate.base > 0 ? (estimate.maritalCount / estimate.base) * 100 : 0,
      tone: "measured" as const,
      available: true,
    },
    ...(estimate.incomeApplied
      ? [
          {
            key: "income",
            label: "年収",
            detail: estimate.incomeLabel,
            method: "割合を適用",
            value: estimate.steps.reduce((sum, step) => sum + step.maritalCount * step.incomeRate, 0),
            ratio: 0,
            tone: "applied" as const,
            available: !incomeIncomplete,
          },
        ]
      : []),
    ...(estimate.heightApplied
      ? [
          {
            key: "height",
            label: "身長",
            detail: heightRangeLabel(conditions.heightMin ?? 0, conditions.heightMax ?? 0),
            method: "仮定（正規分布）",
            value: displayedMatched,
            ratio: displayedPercentage,
            tone: "assumed" as const,
            available: !heightIncomplete,
          },
        ]
      : []),
  ];

  // 年収行の割合は、婚姻歴の人数に対する割合として後から埋める（身長を掛ける前の値）。
  for (const row of rows) {
    if (row.key === "income") {
      row.ratio = estimate.maritalCount > 0 ? (row.value / estimate.maritalCount) * 100 : 0;
    }
  }

  const impactRows = incomplete ? [] : impactOfConditions(dataset, conditions);
  const incomeSensitivity = sensitivityByIncome(dataset, conditions, INCOME_OPTIONS);
  const ageSensitivity = sensitivityByAge(dataset, conditions);
  const displayedCorrected = rounded(estimate.matchedCorrected);
  const displayedMax = rounded(estimate.matchedTheoreticalMax);
  const showCorrected = !incomplete && displayedCorrected > displayedMatched;
  const showTheoreticalMax = !incomplete && displayedMax > displayedCorrected;

  return (
    <section className="result" aria-live="polite" aria-atomic="true">
      {incomplete ? (
        <>
          <p className="statement statement-quiet">
            {subject}で、
            {baseIncomplete
              ? "国勢調査の値が一部欠けているため、母数を確定できません。"
              : heightIncomplete && !incomeIncomplete
                ? "身長の条件まで含めた人数は算出できません。"
                : "年収の条件まで含めた人数は算出できません。"}
          </p>
          <p className="note">
            {baseIncomplete ? estimate.baseUnavailableReason : null}
            {baseIncomplete ? <br /> : null}
            {incomeIncomplete ? estimate.incomeUnavailableReason : null}
            {incomeIncomplete && heightIncomplete ? <br /> : null}
            {heightIncomplete ? estimate.heightUnavailableReason : null}
            <br />
            {baseIncomplete
              ? "一部の地域・年齢の母数が欠けているため、部分的な集計を全体の結果として表示しません。"
              : `母数・婚姻歴${estimate.incomeApplied && !incomeIncomplete ? "・年収" : ""}までの値は保持していますが、条件をすべて満たす合計は出しません。`}
          </p>
        </>
      ) : (
        <p
          className="statement"
          key={`${estimate.matched}-${estimate.base}-${estimate.percentage}`}
        >
          {subject}で、
          {conditionParts.map((part, index) => (
            <span className="nowrap" key={part}>
              {part}
              {index < conditionParts.length - 1 ? "、" : "に"}
            </span>
          ))}
          当てはまる人は{" "}
          <span className="nowrap">
            <span className="figure">
              {estimated(estimate.matched)}
              <span className="figure-unit">人</span>
            </span>
            。
          </span>
        </p>
      )}

      <dl className="stats">
        <div className="stat">
          <dt>母数</dt>
          <dd>
            {baseIncomplete ? (
              <Unavailable reason={estimate.baseUnavailableReason} />
            ) : (
              <>
                {formatJapaneseCount(estimate.base)}
                <span className="unit">人</span>
              </>
            )}
          </dd>
        </div>
        {incomplete ? (
          <>
            <div className="stat">
              <dt>婚姻歴の条件後</dt>
              <dd>
                {baseIncomplete ? (
                  <Unavailable reason={estimate.baseUnavailableReason} />
                ) : (
                  <>
                    {formatJapaneseCount(estimate.maritalCount)}
                    <span className="unit">人</span>
                  </>
                )}
              </dd>
            </div>
            {estimate.incomeApplied ? (
              <div className="stat">
                <dt>年収の条件後</dt>
                <dd>
                  {incomeIncomplete ? (
                    <Unavailable reason={estimate.incomeUnavailableReason} />
                  ) : (
                    <>
                      {estimated(estimate.steps.reduce((sum, step) => sum + step.maritalCount * step.incomeRate, 0))}
                      <span className="unit">人</span>
                    </>
                  )}
                </dd>
              </div>
            ) : null}
            {estimate.heightApplied ? (
              <div className="stat">
                <dt>身長の条件後</dt>
                <dd>
                  <Unavailable reason={estimate.heightUnavailableReason} />
                </dd>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="stat">
              <dt>母数に占める割合</dt>
              <dd>{formatPercentage(displayedPercentage)}</dd>
            </div>
            <div className="stat">
              <dt>人数の目安</dt>
              <dd>{formatOneInN(displayedOneInN)}</dd>
            </div>
          </>
        )}
      </dl>

      <p className="note rarity-note">
        割合は、条件に当てはまる人が母数（同年代の人口）に占める比率です。プロフィールの年収や身長など、自己属性のパーセンタイルとは別の指標で、これらを合成した偏差値は作りません。
      </p>

      <p className="note survey-note">
        推計に使う統計は、国勢調査{SURVEY_YEARS.census}年・就業構造基本調査
        {SURVEY_YEARS.income}年・国民健康・栄養調査{SURVEY_YEARS.height}年です。
        {timeSeriesAvailability().reason}
      </p>

      {!incomplete && (
        <div className="dot-field-block">
          <div
            className="dot-field"
            role="img"
            aria-label={`1,000人あたり約${dots}人`}
          >
            {Array.from({ length: 1000 }, (_, index) => (
              <span key={index} className={index < dots ? "is-on" : ""} />
            ))}
          </div>
          <p className="dot-caption">
            1,000人中 約{dots}人
            <span>1点＝1人</span>
          </p>
        </div>
      )}

      {(showCorrected || showTheoreticalMax) && (
        <div className="note">
          {showCorrected && (
            <p>
              所得「不詳」を既知と同じ割合とみなす補正推計では{" "}
              {formatJapaneseCount(displayedCorrected)}人（
              {formatPercentage((displayedCorrected / estimate.base) * 100)}）。
            </p>
          )}
          {showTheoreticalMax && (
            <p>
              不詳者全員が条件を満たすと仮定した理論上限は{" "}
              {formatJapaneseCount(displayedMax)}人（
              {formatPercentage((displayedMax / estimate.base) * 100)}）。
            </p>
          )}
          <p className="note-caveat">
            いずれもモデル上の仮定に基づく値で、信頼区間でも母集団の厳密な上限でもありません。
          </p>
        </div>
      )}

      {showBounds && (
        <p className="note-bounds">
          婚姻・年収・身長が同時に重なる人数は公表されていません。公表された割合だけから言える範囲は約
          {formatJapaneseCount(boundsRounded.lower)}〜{formatJapaneseCount(boundsRounded.upper)}人です。
          実際の人数はこの範囲のどこかになります。上の推計は公表された割合を掛け合わせた目安で、
          {estimate.matched < bounds.lower || estimate.matched > bounds.upper
            ? "この範囲の外にあります。割合の適用（仮定）が実態と合っていない可能性があります。"
            : "この範囲の中にあります。"}
        </p>
      )}

      {!incomplete && (
        <p className="source-badge">
          <span className="source-badge-label">出典</span>
          国勢調査 2020 ／ 就業構造基本調査 2022
          {estimate.heightApplied ? " ／ 国民健康・栄養調査 2024" : ""}
          <a href="#method-heading">推計の方法</a>
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="button primary"
          onClick={onDownloadPoster}
          disabled={incomplete}
          title={incomplete ? "一部の条件が算出できないため操作できません" : undefined}
        >
          {primaryLabel}
        </button>
        <button type="button" className="button" onClick={onCopyUrl}>
          {copied ? "コピーしました" : "URLをコピー"}
        </button>
        <button
          type="button"
          className="button"
          onClick={copySentence}
          disabled={!sentence}
          title={sentence ? undefined : "一部の条件が算出できないため操作できません"}
        >
          {sentenceCopied ? "コピーしました" : "一文をコピー"}
        </button>
        <button
          type="button"
          className="button"
          onClick={shareOnX}
          disabled={!sentence}
          title={sentence ? undefined : "一部の条件が算出できないため操作できません"}
        >
          Xで共有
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
              {row.available && (
                <span
                  className="breakdown-fill"
                  style={{
                    width: `${Math.max(Math.min(row.ratio, 100), row.value > 0 ? 0.6 : 0)}%`,
                  }}
                />
              )}
            </div>
            <div className="breakdown-value">
              {row.available ? (
                <>
                  {row.key === "income" ? estimated(row.value) : formatCount(row.value)}
                  <span className="unit">人</span>
                </>
              ) : (
                <Unavailable reason={estimate.incomeUnavailableReason} />
              )}
            </div>
            <div className="breakdown-share">
              {row.available ? shareLabel(row.ratio) : "—"}
            </div>
          </div>
        ))}
      </div>

      {impactRows.length > 0 && (
      <div className="impact">
        <h2 className="breakdown-heading">条件を1つ外すと</h2>
        <p className="note impact-note">
          いまの条件から1つだけ条件を外したときの人数です。同時に外すと条件どうしが重なるため、増加は単純に足せません。
        </p>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">外す条件</th>
              <th scope="col">外したときの人数</th>
              <th scope="col">増加</th>
              <th scope="col">倍率</th>
            </tr>
          </thead>
          <tbody>
            {impactRows.map((row) => {
              const shown = rounded(row.matched);
              const delta = shown - displayedMatched;
              return (
                <tr key={row.key} className={row.binding ? "is-current" : ""}>
                  <th scope="row">
                    {row.label}
                    <span className="impact-hint">{row.relaxedLabel}にする</span>
                  </th>
                  <td data-label="外したときの人数">
                    {row.available ? (
                      <span className="nowrap">{formatJapaneseCount(shown)}人</span>
                    ) : (
                      <Unavailable reason={row.reason} />
                    )}
                  </td>
                  <td data-label="増加">
                    {row.available
                      ? (
                        <span className="nowrap">{`${delta > 0 ? "+" : ""}${formatJapaneseCount(delta)}人`}</span>
                      )
                      : "—"}
                  </td>
                  <td data-label="倍率">
                    {row.available && row.multiplier !== null ? (
                      <>
                        {row.multiplier.toFixed(1)}倍
                        {row.binding && <span className="binding">最も効いている</span>}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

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
                <th scope="row">{incomeRangeLabel(row.min, conditions.incomeMax)}</th>
                <td>
                  {row.available ? (
                    <>{estimated(row.matched)}人</>
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
                <td>
                  {row.available ? (
                    formatPercentage(row.percentage)
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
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
                <td>
                  {row.available ? (
                    <>{estimated(row.matched)}人</>
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
                <td>
                  {row.available ? (
                    formatPercentage(row.percentage)
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">
          「広げる」は上下に5歳階級を1つずつ追加、「狭める」は上下から1つずつ外した場合です。
          片方の端が15歳または85歳以上に接する場合は、上下を同時に動かせないため「広げる」行を出しません。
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
                    <td>
                      {step.incomeAvailable ? (
                        estimate.incomeApplied ? formatEstimatedCount(step.matched) : formatCount(step.matched)
                      ) : (
                        <Unavailable reason={step.incomeUnavailableReason} />
                      )}
                    </td>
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
