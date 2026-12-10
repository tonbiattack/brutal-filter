import { compareWithPreviousCensus } from "../engine/history";
import type { Conditions, Dataset } from "../engine/types";

function count(value: number): string {
  return `${Math.round(value).toLocaleString("ja-JP")}人`;
}

function signedPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function signedPoints(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}pt`;
}

function share(value: number, base: number): string {
  if (base === 0) return "—";
  return `${((value / base) * 100).toFixed(2)}%`;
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
  const comparison = compareWithPreviousCensus(dataset, conditions);

  if (comparison.status !== "ok") {
    const incomeOrHeight = (conditions.incomeMin ?? 0) > 0 || (conditions.incomeMax ?? 0) > 0 || (conditions.heightMin ?? 0) > 0 || (conditions.heightMax ?? 0) > 0;
    // 比較できない理由は、条件を変えれば比較できるかどうかが分かる形で出す。
    return (
      <section className="report history-panel" aria-labelledby="history-heading">
        <div className="report-head">
          <h2 id="history-heading">前回調査（2015年）との比較</h2>
        </div>
        <p className="report-lede">{comparison.reason}</p>
        {incomeOrHeight ? (
          <button type="button" className="text-button history-clear" onClick={onClearIncomeHeight}>
            年収・身長の条件を外して比較する
          </button>
        ) : null}
      </section>
    );
  }

  const { previous, current, baseChangePct, maritalChangePct } = comparison;

  return (
    <section className="report history-panel" aria-labelledby="history-heading">
      <div className="report-head">
        <h2 id="history-heading">前回調査（2015年）との比較</h2>
      </div>
      <p className="report-lede">
        2015年と2020年で、年齢階級と配偶関係の区分は同じです。母数と、婚姻歴の条件に当てはまる人がどう変わったかを見ます。
      </p>

      <table className="data-table text-first history-table">
        <caption>2015年と2020年の比較（選択中の条件）</caption>
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th scope="col">2015年</th>
            <th scope="col">2020年</th>
            <th scope="col">増減</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">母数（同年代の人口）</th>
            <td data-label="2015年">{count(previous.base)}</td>
            <td data-label="2020年">{count(current.base)}</td>
            <td data-label="増減">{signedPercent(baseChangePct)}</td>
          </tr>
          <tr>
            <th scope="row">条件に当てはまる人</th>
            <td data-label="2015年">{count(previous.marital)}</td>
            <td data-label="2020年">{count(current.marital)}</td>
            <td data-label="増減">{signedPercent(maritalChangePct)}</td>
          </tr>
          <tr>
            <th scope="row">母数に占める割合</th>
            <td data-label="2015年">{share(previous.marital, previous.base)}</td>
            <td data-label="2020年">{share(current.marital, current.base)}</td>
            <td data-label="増減">{signedPoints(maritalChangePct - baseChangePct)}</td>
          </tr>
        </tbody>
      </table>

      <p className="note">
        所得・身長は2015年に同じ定義の表がないため比較しません。増減は2020年の値が2015年より何%多い・少ないかを示します。割合の増減は、母数の変化を除いた差をポイント（pt）で示します。
      </p>
      <p className="note source-note">
        出典：総務省「国勢調査」2015年 第5-2表、2020年 第5表（e-Stat）。2015年は85歳以上を合算して2020年と同じ年齢区分にしています。
      </p>
    </section>
  );
}
