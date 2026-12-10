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
import { formatJapaneseCount } from "../engine/format";
import { estimateConditionText, estimateSubject, shareSentence } from "../engine/summary";
import { useI18n } from "../i18n";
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

/** 算出不可のセル。0人と誤読されないよう、数字ではなく理由を出す。 */
function Unavailable({ reason }: { reason: string | null }) {
  const { tr } = useI18n();
  return (
    <span className="unavailable" title={reason ?? undefined}>
      {tr("算出不可")}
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
  const { lang, tr, fmtInt, incomeRange, heightRange, pref } = useI18n();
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
  const countText = (value: number) =>
    lang === "en" ? `${fmtInt(value)} people` : `${formatJapaneseCount(value)}人`;
  const estimated = (value: number) => countText(rounded(value));
  const percentageText = (value: number) =>
    `${value.toFixed(2)}%`;
  const oneInText = (value: number | null) =>
    value && value > 0 ? `${tr("何人に1人")} ${fmtInt(value)}` : "—";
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

  const englishRange = () => {
    const minAge = 15 + conditions.ageFrom * 5;
    const maxAge = conditions.ageTo >= 14 ? "85+" : String(15 + conditions.ageTo * 5 + 4);
    return `${minAge}–${maxAge}`;
  };

  const englishFilterText = () => {
    const parts = [`${tr("年齢")} ${englishRange()}`];
    if (!conditions.maritals.includes("any")) {
      parts.push(conditions.maritals.map((marital) => tr(MARITAL_DETAIL[marital])).join(" / "));
    }
    if (conditions.incomeMin > 0 || conditions.incomeMax > 0) {
      parts.push(`income ${incomeRange(conditions.incomeMin, conditions.incomeMax ?? 0)}`);
    }
    if ((conditions.heightMin ?? 0) > 0 || (conditions.heightMax ?? 0) > 0) {
      parts.push(`height ${heightRange(conditions.heightMin ?? 0, conditions.heightMax ?? 0)}`);
    }
    const place = conditions.prefectures.includes("00000")
      ? pref("00000")
      : conditions.prefectures.map((code) => pref(code)).join(", ");
    return `${parts.join(" · ")} · ${place}`;
  };

  const copySentence = () => {
    if (!sentence) return;
    const done = () => {
      setSentenceCopied(true);
      window.setTimeout(() => setSentenceCopied(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(sentence).then(done, () => {
        window.prompt(tr("この一文をコピーしてください"), sentence);
      });
    } else {
      window.prompt(tr("この一文をコピーしてください"), sentence);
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
        <p className="statement statement-quiet">{tr("この条件では推計できません。")}</p>
        <p className="note">{estimate.unavailableReason}</p>
      </section>
    );
  }

  const rows = [
    {
      key: "base",
      label: tr("母数"),
      detail: lang === "en" ? englishFilterText() : `${sexWord}・${estimate.ageRangeLabel}・${estimate.prefectureLabel}`,
      method: tr("実測"),
      value: estimate.base,
      ratio: 100,
      tone: "measured" as const,
      available: true,
    },
    {
      key: "marital",
      label: tr("婚姻歴"),
      detail: conditions.maritals.includes("any")
        ? tr("こだわらない")
        : conditions.maritals.map((marital) => tr(MARITAL_DETAIL[marital])).join(lang === "en" ? " / " : "・"),
      method: tr("実測"),
      value: estimate.maritalCount,
      ratio: estimate.base > 0 ? (estimate.maritalCount / estimate.base) * 100 : 0,
      tone: "measured" as const,
      available: true,
    },
    ...(estimate.incomeApplied
      ? [
          {
            key: "income",
            label: tr("年収"),
            detail: lang === "en" ? incomeRange(conditions.incomeMin, conditions.incomeMax ?? 0) : estimate.incomeLabel,
            method: tr("割合を適用"),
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
            label: tr("身長"),
            detail: lang === "en" ? heightRange(conditions.heightMin ?? 0, conditions.heightMax ?? 0) : heightRangeLabel(conditions.heightMin ?? 0, conditions.heightMax ?? 0),
            method: tr("仮定（正規分布）"),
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
            {lang === "en" ? (
              <>
                {tr("この条件では推計できません。")}{" "}
                {baseIncomplete
                  ? "Part of the census base is missing, so the base population cannot be fixed."
                  : heightIncomplete && !incomeIncomplete
                    ? "The estimate including the height filter cannot be computed."
                    : "The estimate including the income filter cannot be computed."}
              </>
            ) : (
              <>
                {subject}で、
                {baseIncomplete
                  ? "国勢調査の値が一部欠けているため、母数を確定できません。"
                  : heightIncomplete && !incomeIncomplete
                    ? "身長の条件まで含めた人数は算出できません。"
                    : "年収の条件まで含めた人数は算出できません。"}
              </>
            )}
          </p>
          <p className="note">
            {baseIncomplete ? estimate.baseUnavailableReason : null}
            {baseIncomplete ? <br /> : null}
            {incomeIncomplete ? estimate.incomeUnavailableReason : null}
            {incomeIncomplete && heightIncomplete ? <br /> : null}
            {heightIncomplete ? estimate.heightUnavailableReason : null}
            <br />
            {baseIncomplete
              ? lang === "en"
                ? "Because some regional or age cells are missing, partial counts are not shown as the total."
                : "一部の地域・年齢の母数が欠けているため、部分的な集計を全体の結果として表示しません。"
              : lang === "en"
                ? `Base and marital-status figures are kept, but no combined total is shown.`
                : `母数・婚姻歴${estimate.incomeApplied && !incomeIncomplete ? "・年収" : ""}までの値は保持していますが、条件をすべて満たす合計は出しません。`}
          </p>
        </>
      ) : lang === "en" ? (
        <p className="statement">
          {conditions.sex === "male" ? "Men" : "Women"} aged {englishRange()} in{" "}
          {conditions.prefectures.includes("00000") ? "Japan" : conditions.prefectures.map((code) => pref(code)).join(", ")}
          {" "}who match the filters:{" "}
          <span className="nowrap">
            <span className="figure">
              {fmtInt(displayedMatched)}
              <span className="figure-unit"> people</span>
            </span>
            .
          </span>{" "}
          <span className="statement-filters">{englishFilterText()}</span>
        </p>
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
          <dt>{tr("母数")}</dt>
          <dd>
            {baseIncomplete ? (
              <Unavailable reason={estimate.baseUnavailableReason} />
            ) : (
              <>
                {countText(estimate.base)}
              </>
            )}
          </dd>
        </div>
        {incomplete ? (
          <>
            <div className="stat">
              <dt>{lang === "en" ? "After marital filter" : "婚姻歴の条件後"}</dt>
              <dd>
                {baseIncomplete ? (
                  <Unavailable reason={estimate.baseUnavailableReason} />
                ) : (
                  <>{countText(estimate.maritalCount)}</>
                )}
              </dd>
            </div>
            {estimate.incomeApplied ? (
              <div className="stat">
                <dt>{lang === "en" ? "After income filter" : "年収の条件後"}</dt>
                <dd>
                  {incomeIncomplete ? (
                    <Unavailable reason={estimate.incomeUnavailableReason} />
                  ) : (
                    <>
                      {estimated(estimate.steps.reduce((sum, step) => sum + step.maritalCount * step.incomeRate, 0))}
                    </>
                  )}
                </dd>
              </div>
            ) : null}
            {estimate.heightApplied ? (
              <div className="stat">
                <dt>{lang === "en" ? "After height filter" : "身長の条件後"}</dt>
                <dd>
                  <Unavailable reason={estimate.heightUnavailableReason} />
                </dd>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="stat">
              <dt>{tr("母数に占める割合")}</dt>
              <dd>{percentageText(displayedPercentage)}</dd>
            </div>
            <div className="stat">
              <dt>{tr("人数の目安")}</dt>
              <dd>{oneInText(displayedOneInN)}</dd>
            </div>
          </>
        )}
      </dl>

      <p className="note rarity-note">
        {lang === "en"
          ? "The share is the number of matching people divided by the base population (people of the same age). It is not a percentile of your own income or height, and no combined score is produced."
          : "割合は、条件に当てはまる人が母数（同年代の人口）に占める比率です。プロフィールの年収や身長など、自己属性のパーセンタイルとは別の指標で、これらを合成した偏差値は作りません。"}
      </p>

      <p className="note survey-note">
        {lang === "en"
          ? `Sources: ${SURVEY_YEARS.census} census, ${SURVEY_YEARS.income} employment survey, ${SURVEY_YEARS.height} nutrition survey.`
          : `推計に使う統計は、国勢調査${SURVEY_YEARS.census}年・就業構造基本調査${SURVEY_YEARS.income}年・国民健康・栄養調査${SURVEY_YEARS.height}年です。`}
        {timeSeriesAvailability().reason}
      </p>

      {!incomplete && (
        <div className="dot-field-block">
          <div
            className="dot-field"
            role="img"
            aria-label={lang === "en" ? `about ${dots} people per 1,000` : `1,000人あたり約${dots}人`}
          >
            {Array.from({ length: 1000 }, (_, index) => (
              <span key={index} className={index < dots ? "is-on" : ""} />
            ))}
          </div>
          <p className="dot-caption">
            {lang === "en" ? `about ${dots} in 1,000` : <>1,000人中 約{dots}人</>}
            <span>{lang === "en" ? "1 dot = 1 person" : "1点＝1人"}</span>
          </p>
        </div>
      )}

      {(showCorrected || showTheoreticalMax) && (
        <div className="note">
          {showCorrected && (
            <p>
              {lang === "en"
                ? `If "unknown income" follows the same distribution as known answers, the adjusted estimate is ${countText(displayedCorrected)} (${percentageText((displayedCorrected / estimate.base) * 100)}).`
                : <>所得「不詳」を既知と同じ割合とみなす補正推計では {formatJapaneseCount(displayedCorrected)}人（{percentageText((displayedCorrected / estimate.base) * 100)}）。</>}
            </p>
          )}
          {showTheoreticalMax && (
            <p>
              {lang === "en"
                ? `If every "unknown" person matched, the theoretical upper bound would be ${countText(displayedMax)} (${percentageText((displayedMax / estimate.base) * 100)}).`
                : <>不詳者全員が条件を満たすと仮定した理論上限は {formatJapaneseCount(displayedMax)}人（{percentageText((displayedMax / estimate.base) * 100)}）。</>}
            </p>
          )}
          <p className="note-caveat">
            {lang === "en"
              ? "Both are model assumptions, not confidence intervals or strict upper limits."
              : "いずれもモデル上の仮定に基づく値で、信頼区間でも母集団の厳密な上限でもありません。"}
          </p>
        </div>
      )}

      {showBounds && (
        <p className="note-bounds">
          {lang === "en" ? (
            <>
              The number of people matching marital status, income and height at the same time is not published. The
              range implied by the published shares is {countText(boundsRounded.lower)} to {countText(boundsRounded.upper)}.
              The estimate above multiplies the published shares and{" "}
              {estimate.matched < bounds.lower || estimate.matched > bounds.upper
                ? "falls outside this range. The independence assumption may not hold."
                : "falls inside this range."}
            </>
          ) : (
            <>
              婚姻・年収・身長が同時に重なる人数は公表されていません。公表された割合だけから言える範囲は約
              {formatJapaneseCount(boundsRounded.lower)}〜{formatJapaneseCount(boundsRounded.upper)}人です。
              実際の人数はこの範囲のどこかになります。上の推計は公表された割合を掛け合わせた目安で、
              {estimate.matched < bounds.lower || estimate.matched > bounds.upper
                ? "この範囲の外にあります。割合の適用（仮定）が実態と合っていない可能性があります。"
                : "この範囲の中にあります。"}
            </>
          )}
        </p>
      )}

      {!incomplete && (
        <p className="source-badge">
          <span className="source-badge-label">{tr("出典")}</span>
          {lang === "en" ? "Census 2020 / Employment survey 2022" : "国勢調査 2020 ／ 就業構造基本調査 2022"}
          {estimate.heightApplied ? (lang === "en" ? " / Nutrition survey 2024" : " ／ 国民健康・栄養調査 2024") : ""}
          <a href="#method-heading">{tr("推計の方法")}</a>
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="button primary"
          onClick={onDownloadPoster}
          disabled={incomplete}
          title={incomplete ? tr("一部の条件が算出できないため操作できません") : undefined}
        >
          {tr(primaryLabel)}
        </button>
        <button type="button" className="button" onClick={onCopyUrl}>
          {copied ? tr("コピーしました") : tr("URLをコピー")}
        </button>
        <button
          type="button"
          className="button"
          onClick={copySentence}
          disabled={!sentence}
          title={sentence ? undefined : tr("一部の条件が算出できないため操作できません")}
        >
          {sentenceCopied ? tr("コピーしました") : tr("一文をコピー")}
        </button>
        <button
          type="button"
          className="button"
          onClick={shareOnX}
          disabled={!sentence}
          title={sentence ? undefined : tr("一部の条件が算出できないため操作できません")}
        >
          {lang === "en" ? "Share on X" : "Xで共有"}
        </button>
      </div>

      <div className="breakdown">
        <h2 className="breakdown-heading">{lang === "en" ? "People by filter" : "条件ごとの人数"}</h2>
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
                  {row.key === "income" ? estimated(row.value) : countText(row.value)}
                </>
              ) : (
                <Unavailable reason={estimate.incomeUnavailableReason} />
              )}
            </div>
            <div className="breakdown-share">
              {row.available ? percentageText(row.ratio) : "—"}
            </div>
          </div>
        ))}
      </div>

      {impactRows.length > 0 && (
      <div className="impact">
        <h2 className="breakdown-heading">{tr("条件を1つ外すと")}</h2>
        <p className="note impact-note">
          {lang === "en"
            ? "People matching the filters with exactly one filter removed. Removing two at once is not additive because the filters overlap."
            : "いまの条件から1つだけ条件を外したときの人数です。同時に外すと条件どうしが重なるため、増加は単純に足せません。"}
        </p>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{lang === "en" ? "Filter dropped" : "外す条件"}</th>
              <th scope="col">{lang === "en" ? "People if dropped" : "外したときの人数"}</th>
              <th scope="col">{tr("増加")}</th>
              <th scope="col">{tr("倍率")}</th>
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
                    <span className="impact-hint">
                      {lang === "en" ? `→ ${row.relaxedLabel}` : `${row.relaxedLabel}にする`}
                    </span>
                  </th>
                  <td data-label="外したときの人数">
                    {row.available ? (
                      <span className="nowrap">{countText(shown)}</span>
                    ) : (
                      <Unavailable reason={row.reason} />
                    )}
                  </td>
                  <td data-label="増加">
                    {row.available
                      ? (
                        <span className="nowrap">{`${delta > 0 ? "+" : ""}${countText(delta)}`}</span>
                      )
                      : "—"}
                  </td>
                  <td data-label="倍率">
                    {row.available && row.multiplier !== null ? (
                      <>
                        {row.multiplier.toFixed(1)}×
                        {row.binding && <span className="binding">{lang === "en" ? "Most influential" : "最も効いている"}</span>}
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
          {tr("感度分析")}
          <span className="summary-hint">
            {lang === "en" ? "How the count changes when a filter moves" : "条件を動かすと人数はどう変わるか"}
          </span>
        </summary>

        <h3>{lang === "en" ? "Change the income floor" : "年収の下限を変える"}</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{lang === "en" ? "Income floor" : "年収の下限"}</th>
              <th scope="col">{lang === "en" ? "People matching" : "当てはまる人数"}</th>
              <th scope="col">{lang === "en" ? "Share of base" : "母数に対する割合"}</th>
            </tr>
          </thead>
          <tbody>
            {incomeSensitivity.map((row) => (
              <tr key={row.min} className={row.min === conditions.incomeMin ? "is-current" : ""}>
                <th scope="row">
                  {lang === "en"
                    ? incomeRange(row.min, conditions.incomeMax)
                    : incomeRangeLabel(row.min, conditions.incomeMax)}
                </th>
                <td>
                  {row.available ? (
                    <>{estimated(row.matched)}</>
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
                <td>
                  {row.available ? (
                    percentageText(row.percentage)
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>{lang === "en" ? "Widen or narrow the age range" : "年齢範囲を広げる・狭める"}</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{tr("年齢")}</th>
              <th scope="col">{lang === "en" ? "People matching" : "当てはまる人数"}</th>
              <th scope="col">{lang === "en" ? "Share of that base" : "その範囲の母数に対する割合"}</th>
            </tr>
          </thead>
          <tbody>
            {ageSensitivity.map((row) => (
              <tr key={row.key} className={row.key === "base" ? "is-current" : ""}>
                <th scope="row">{row.label}</th>
                <td>
                  {row.available ? (
                    <>{estimated(row.matched)}</>
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
                <td>
                  {row.available ? (
                    percentageText(row.percentage)
                  ) : (
                    <Unavailable reason={row.reason} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">
          {lang === "en"
            ? '"Widen" adds one five-year class at the top and bottom; "narrow" removes one. When an edge already touches 15 or 85+, the widen row is not shown.'
            : "「広げる」は上下に5歳階級を1つずつ追加、「狭める」は上下から1つずつ外した場合です。片方の端が15歳または85歳以上に接する場合は、上下を同時に動かせないため「広げる」行を出しません。"}
        </p>

        {estimate.steps.length > 1 && (
          <>
            <h3>{lang === "en" ? "Breakdown by age class" : "年齢階級別の内訳"}</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{tr("年齢")}</th>
                  <th scope="col">{tr("母数")}</th>
                  <th scope="col">{lang === "en" ? "After marital filter" : "婚姻歴の条件後"}</th>
                  <th scope="col">{lang === "en" ? "After income filter" : "年収の条件後"}</th>
                </tr>
              </thead>
              <tbody>
                {estimate.steps.map((step) => (
                  <tr key={step.ageCode}>
                    <th scope="row">{step.ageLabel}</th>
                    <td>{countText(step.base)}</td>
                    <td>{countText(step.maritalCount)}</td>
                    <td>
                      {step.incomeAvailable ? (
                        estimate.incomeApplied ? estimated(step.matched) : countText(step.matched)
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
