import { compareWithPreviousCensus } from "../engine/history";
import { useI18n } from "../i18n";
import type { Conditions, Dataset } from "../engine/types";

function signed(value: number, suffix: string): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}${suffix}`;
}

interface Props {
  dataset: Dataset;
  conditions: Conditions;
  onClearIncomeHeight: () => void;
}

/**
 * 2015年国勢調査との比較。
 *
 * 2015年に同じ定義の表がある「母数」と「婚姻歴」だけを比べる。
 * 所得・身長は定義が揃わないため比較しない（古い年収を現在の年収として扱わない）。
 */
export function HistoryPanel({ dataset, conditions, onClearIncomeHeight }: Props) {
  const { lang, tr, fmtCount } = useI18n();
  const comparison = compareWithPreviousCensus(dataset, conditions);

  if (comparison.status !== "ok") {
    const incomeOrHeight =
      (conditions.incomeMin ?? 0) > 0 ||
      (conditions.incomeMax ?? 0) > 0 ||
      (conditions.heightMin ?? 0) > 0 ||
      (conditions.heightMax ?? 0) > 0;
    // 比較できない理由は、条件を変えれば比較できるかどうかが分かる形で出す。
    return (
      <section className="report history-panel" aria-labelledby="history-heading">
        <div className="report-head">
          <h2 id="history-heading">{tr("前回調査（2015年）との比較")}</h2>
        </div>
        <p className="report-lede">
          {lang === "en"
            ? "The 2015 census does not have a table with the same definitions for this filter, so the comparison is not available."
            : comparison.reason}
        </p>
        {incomeOrHeight ? (
          <button type="button" className="text-button history-clear" onClick={onClearIncomeHeight}>
            {tr("年収・身長の条件を外して比較する")}
          </button>
        ) : null}
      </section>
    );
  }

  const { previous, current, baseChangePct, maritalChangePct } = comparison;
  const share = (value: number, base: number) =>
    base === 0 ? "—" : `${((value / base) * 100).toFixed(2)}%`;

  return (
    <section className="report history-panel" aria-labelledby="history-heading">
      <div className="report-head">
        <h2 id="history-heading">{tr("前回調査（2015年）との比較")}</h2>
      </div>
      <p className="report-lede">
        {lang === "en"
          ? "The age classes and marital-status categories are the same in 2015 and 2020. This compares the base population and the number of people matching the marital filter."
          : "2015年と2020年で、年齢階級と配偶関係の区分は同じです。母数と、婚姻歴の条件に当てはまる人がどう変わったかを見ます。"}
      </p>

      <table className="data-table text-first history-table">
        <caption>{lang === "en" ? "2015 vs 2020 (current filters)" : "2015年と2020年の比較（選択中の条件）"}</caption>
        <thead>
          <tr>
            <th scope="col">{lang === "en" ? "Item" : "項目"}</th>
            <th scope="col">{tr("2015年")}</th>
            <th scope="col">{tr("2020年")}</th>
            <th scope="col">{tr("増減")}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{lang === "en" ? "Base population (same ages)" : "母数（同年代の人口）"}</th>
            <td data-label={tr("2015年")}>{fmtCount(previous.base)}</td>
            <td data-label={tr("2020年")}>{fmtCount(current.base)}</td>
            <td data-label={tr("増減")}>{signed(baseChangePct, "%")}</td>
          </tr>
          <tr>
            <th scope="row">{lang === "en" ? "People matching the filter" : "条件に当てはまる人"}</th>
            <td data-label={tr("2015年")}>{fmtCount(previous.marital)}</td>
            <td data-label={tr("2020年")}>{fmtCount(current.marital)}</td>
            <td data-label={tr("増減")}>{signed(maritalChangePct, "%")}</td>
          </tr>
          <tr>
            <th scope="row">{lang === "en" ? "Share of the base" : "母数に占める割合"}</th>
            <td data-label={tr("2015年")}>{share(previous.marital, previous.base)}</td>
            <td data-label={tr("2020年")}>{share(current.marital, current.base)}</td>
            <td data-label={tr("増減")}>{signed(maritalChangePct - baseChangePct, "pt")}</td>
          </tr>
        </tbody>
      </table>

      <p className="note">
        {lang === "en"
          ? "Income and height are not compared because the 2015 census has no table with the same definitions. The change is the 2020 figure relative to 2015. The share change is shown in percentage points (pt), excluding the effect of a changing base."
          : "所得・身長は2015年に同じ定義の表がないため比較しません。増減は2020年の値が2015年より何%多い・少ないかを示します。割合の増減は、母数の変化を除いた差をポイント（pt）で示します。"}
      </p>
      <p className="note source-note">
        {lang === "en"
          ? "Sources: Statistics Bureau, Census 2015 Table 5-2 and Census 2020 Table 5 (e-Stat). For 2015, ages 85+ are combined to match the 2020 classes."
          : "出典：総務省「国勢調査」2015年 第5-2表、2020年 第5表（e-Stat）。2015年は85歳以上を合算して2020年と同じ年齢区分にしています。"}
      </p>
    </section>
  );
}
